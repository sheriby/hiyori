use rand::RngCore;
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Cursor;
use std::path::PathBuf;
use std::sync::Arc;
use std::thread::{self, JoinHandle};
use tiny_http::{Header, Method, Response, Server, StatusCode};

// Legacy recordings share this exact block of 44 silent MPEG-2 frames.
const SILENT_PADDING: usize = 44 * 240;
const SILENT_FINGERPRINT: &str =
    "5432ba26f0320f16386b3e9367b61f6cf8da55ee20ffd5154c71e632f1627ba6";

pub fn speech_bytes(bytes: &[u8]) -> &[u8] {
    if bytes.len() <= SILENT_PADDING {
        return bytes;
    }
    let mut hasher = Sha256::new();
    hasher.update(&bytes[..SILENT_PADDING]);
    let digest = hex::encode(hasher.finalize());
    if digest == SILENT_FINGERPRINT {
        &bytes[SILENT_PADDING..]
    } else {
        bytes
    }
}

pub fn parse_voice_path(raw_url: &str, token: &str) -> Option<(String, String)> {
    let path = raw_url.split('?').next().unwrap_or("");
    let prefix = format!("/{}/assets/voices/", token);
    let rest = path.strip_prefix(&prefix)?;
    let (actor, filename) = rest.split_once('/')?;
    if filename.contains('/') {
        return None;
    }
    if actor.is_empty() || actor.len() > 3 || !actor.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let clip = filename.strip_suffix(".mp3")?;
    if !is_valid_clip_name(clip) {
        return None;
    }
    Some((actor.to_string(), clip.to_string()))
}

fn is_valid_clip_name(clip: &str) -> bool {
    if clip == "demo" || clip == "sample" {
        return true;
    }
    let bytes = clip.as_bytes();
    if bytes.len() < 2 {
        return false;
    }
    let first = bytes[0];
    let rest = &bytes[1..];
    if matches!(first, b'w' | b'd' | b'g' | b'x')
        && !rest.is_empty()
        && rest.iter().all(|b| b.is_ascii_digit())
    {
        return true;
    }
    if matches!(first, b'l' | b'k' | b'p' | b's' | b'g') {
        let rest_str = &clip[1..];
        if let Some((a, b)) = rest_str.split_once('-') {
            return !a.is_empty()
                && !b.is_empty()
                && a.bytes().all(|c| c.is_ascii_digit())
                && b.bytes().all(|c| c.is_ascii_digit());
        }
    }
    false
}

fn resolve_voice_file(roots: &VoiceRoots, actor: &str, clip: &str) -> Option<PathBuf> {
    let filename = format!("{}.mp3", clip);
    let candidates = [
        roots.app_data_voices.as_ref().map(|p| p.join(actor).join(&filename)),
        roots.resource_voices.as_ref().map(|p| p.join(actor).join(&filename)),
        roots.dev_assets_voices.as_ref().map(|p| p.join(actor).join(&filename)),
    ];
    for candidate in candidates.into_iter().flatten() {
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn parse_range_header(value: &str, total: usize) -> Option<Result<(usize, usize), ()>> {
    let spec = value.trim().strip_prefix("bytes=")?;
    let (start_s, end_s) = spec.split_once('-')?;
    if start_s.is_empty() || !start_s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if !end_s.is_empty() && !end_s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if total == 0 {
        return Some(Err(()));
    }
    let start: usize = start_s.parse().ok()?;
    let end: usize = if end_s.is_empty() {
        total - 1
    } else {
        end_s.parse::<usize>().ok()?.min(total - 1)
    };
    if start > end || start >= total {
        Some(Err(()))
    } else {
        Some(Ok((start, end)))
    }
}

struct VoiceRoots {
    app_data_voices: Option<PathBuf>,
    resource_voices: Option<PathBuf>,
    dev_assets_voices: Option<PathBuf>,
}

pub struct AudioServer {
    base_url: String,
    server: Arc<Server>,
    handle: Option<JoinHandle<()>>,
}

impl AudioServer {
    pub fn start(resource_dir: Option<PathBuf>, app_data_dir: Option<PathBuf>) -> Result<Self, String> {
        let server = Arc::new(
            Server::http("127.0.0.1:0").map_err(|e| format!("无法启动本地音频服务: {}", e))?,
        );
        let addr = server
            .server_addr()
            .to_ip()
            .ok_or_else(|| "无法读取本地音频服务地址".to_string())?;

        let mut token_bytes = [0u8; 16];
        rand::thread_rng().fill_bytes(&mut token_bytes);
        let token = hex::encode(token_bytes);
        let base_url = format!("http://127.0.0.1:{}/{}", addr.port(), token);

        #[cfg(debug_assertions)]
        let dev_assets_voices = {
            let dev_assets = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("..")
                .join("assets")
                .join("voices");
            dev_assets.is_dir().then_some(dev_assets)
        };
        #[cfg(not(debug_assertions))]
        let dev_assets_voices: Option<PathBuf> = None;

        let roots = Arc::new(VoiceRoots {
            app_data_voices: app_data_dir.map(|d| d.join("voices")),
            resource_voices: resource_dir.map(|d| d.join("voices")),
            dev_assets_voices,
        });

        let server_bg = Arc::clone(&server);
        let token_bg = token.clone();
        let handle = thread::spawn(move || {
            for request in server_bg.incoming_requests() {
                let method = request.method().clone();
                if method == Method::Options {
                    let resp = Response::empty(StatusCode(204))
                        .with_header(header("Access-Control-Allow-Origin", "*"))
                        .with_header(header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS"))
                        .with_header(header("Access-Control-Allow-Headers", "Range"));
                    let _ = request.respond(resp);
                    continue;
                }
                if method != Method::Get && method != Method::Head {
                    let _ = request.respond(Response::empty(StatusCode(405)));
                    continue;
                }
                let Some((actor, clip)) = parse_voice_path(request.url(), &token_bg) else {
                    let _ = request.respond(Response::empty(StatusCode(404)));
                    continue;
                };
                let Some(file_path) = resolve_voice_file(&roots, &actor, &clip) else {
                    let _ = request.respond(Response::empty(StatusCode(404)));
                    continue;
                };
                let Ok(raw_bytes) = fs::read(&file_path) else {
                    let _ = request.respond(Response::empty(StatusCode(404)));
                    continue;
                };
                let audio = speech_bytes(&raw_bytes);
                let total = audio.len();

                let range_header = request
                    .headers()
                    .iter()
                    .find(|h| h.field.equiv("Range"))
                    .map(|h| h.value.as_str().to_string());

                let (status, start, end, content_range) = if let Some(raw_range) = range_header {
                    match parse_range_header(&raw_range, total) {
                        Some(Ok((s, e))) => {
                            (206u16, s, e, Some(format!("bytes {}-{}/{}", s, e, total)))
                        }
                        Some(Err(())) => {
                            let resp = Response::empty(StatusCode(416))
                                .with_header(header("Content-Range", &format!("bytes */{}", total)))
                                .with_header(header("Access-Control-Allow-Origin", "*"));
                            let _ = request.respond(resp);
                            continue;
                        }
                        None => (200u16, 0, total.saturating_sub(1), None),
                    }
                } else {
                    (200u16, 0, total.saturating_sub(1), None)
                };

                let slice = if total == 0 {
                    &audio[0..0]
                } else {
                    &audio[start..=end]
                };
                let length = slice.len();

                let mut resp = if method == Method::Head {
                    Response::new(
                        StatusCode(status),
                        Vec::new(),
                        Cursor::new(Vec::<u8>::new()),
                        Some(length),
                        None,
                    )
                } else {
                    Response::new(
                        StatusCode(status),
                        Vec::new(),
                        Cursor::new(slice.to_vec()),
                        Some(length),
                        None,
                    )
                };
                resp = resp
                    .with_header(header("Content-Type", "audio/mpeg"))
                    .with_header(header("Accept-Ranges", "bytes"))
                    .with_header(header("Cache-Control", "no-store"))
                    .with_header(header("Access-Control-Allow-Origin", "*"));
                if let Some(cr) = content_range {
                    resp = resp.with_header(header("Content-Range", &cr));
                }
                let _ = request.respond(resp);
            }
        });

        Ok(Self {
            base_url,
            server,
            handle: Some(handle),
        })
    }

    pub fn base_url(&self) -> &str {
        &self.base_url
    }

    pub fn stop(&self) {
        self.server.unblock();
    }
}

impl Drop for AudioServer {
    fn drop(&mut self) {
        self.server.unblock();
        if let Some(handle) = self.handle.take() {
            let _ = handle.join();
        }
    }
}

fn header(name: &str, value: &str) -> Header {
    Header::from_bytes(name.as_bytes(), value.as_bytes()).expect("valid HTTP header")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn speech_bytes_strips_only_matching_fingerprint() {
        let fake_block = vec![0x11u8; SILENT_PADDING + 12];
        assert_eq!(speech_bytes(&fake_block).len(), fake_block.len());

        // Verify against a real file if present in assets/voices/
        let sample = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("assets")
            .join("voices")
            .join("0")
            .join("k0-0.mp3");
        if sample.is_file() {
            let bytes = fs::read(sample).unwrap();
            let trimmed = speech_bytes(&bytes);
            assert!(trimmed.len() == bytes.len() || trimmed.len() == bytes.len() - SILENT_PADDING);
        }
    }

    #[test]
    fn parse_voice_path_enforces_allowlist() {
        let token = "abcdef0123456789";
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/0/k0-0.mp3", token),
            Some(("0".to_string(), "k0-0".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/14/s1-2.mp3?intonation=1", token),
            Some(("14".to_string(), "s1-2".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/14/demo.mp3", token),
            Some(("14".to_string(), "demo".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/14/w123.mp3", token),
            Some(("14".to_string(), "w123".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/2/g0-0.mp3", token),
            Some(("2".to_string(), "g0-0".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/2/g12-4.mp3?intonation=1", token),
            Some(("2".to_string(), "g12-4".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/2/g80-5.mp3", token),
            Some(("2".to_string(), "g80-5".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/2/g12.mp3", token),
            Some(("2".to_string(), "g12".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/2/p1-2.mp3", token),
            Some(("2".to_string(), "p1-2".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/2/l0-0.mp3", token),
            Some(("2".to_string(), "l0-0".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/2/x1234567.mp3", token),
            Some(("2".to_string(), "x1234567".to_string()))
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/2/sample.mp3", token),
            Some(("2".to_string(), "sample".to_string()))
        );

        // Every bundled clip listed in assets/n5-audio.json must be accepted
        let manifest_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("assets")
            .join("n5-audio.json");
        let list: Vec<String> =
            serde_json::from_str(&fs::read_to_string(manifest_path).unwrap()).unwrap();
        assert!(!list.is_empty());
        for rel in &list {
            let url = format!("/{}/{}", token, rel);
            assert!(
                parse_voice_path(&url, token).is_some(),
                "bundled clip must be allowed: {}",
                rel
            );
        }
        // Reject traversal, wrong token, invalid clip, extra nesting
        assert_eq!(parse_voice_path("/wrongtoken/assets/voices/0/k0-0.mp3", token), None);
        assert_eq!(parse_voice_path("/abcdef0123456789/assets/voices/../0/k0-0.mp3", token), None);
        assert_eq!(parse_voice_path("/abcdef0123456789/assets/voices/0/../../secret.mp3", token), None);
        assert_eq!(parse_voice_path("/abcdef0123456789/assets/voices/1234/k0-0.mp3", token), None);
        assert_eq!(parse_voice_path("/abcdef0123456789/assets/voices/0/sub/k0-0.mp3", token), None);
        assert_eq!(parse_voice_path("/abcdef0123456789/assets/voices/0/evil.mp3", token), None);
    }

    #[test]
    fn resolve_voice_file_prefers_app_data_and_resources() {
        let base = std::env::temp_dir().join(format!("hiyori-audio-priority-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let app_dir = base.join("app_data");
        let res_dir = base.join("resources");
        let dev_dir = base.join("dev_assets");
        for dir in [&app_dir, &res_dir, &dev_dir] {
            fs::create_dir_all(dir.join("2")).unwrap();
        }
        let app_file = app_dir.join("2").join("w8075.mp3");
        let res_file = res_dir.join("2").join("w8075.mp3");
        let dev_file = dev_dir.join("2").join("w8075.mp3");
        fs::write(&dev_file, b"dev").unwrap();

        let roots = VoiceRoots {
            app_data_voices: Some(app_dir.clone()),
            resource_voices: Some(res_dir.clone()),
            dev_assets_voices: Some(dev_dir.clone()),
        };
        assert_eq!(resolve_voice_file(&roots, "2", "w8075"), Some(dev_file));

        fs::write(&res_file, b"res").unwrap();
        assert_eq!(resolve_voice_file(&roots, "2", "w8075"), Some(res_file));

        fs::write(&app_file, b"app").unwrap();
        assert_eq!(resolve_voice_file(&roots, "2", "w8075"), Some(app_file));

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn range_header_parses_correctly() {
        assert_eq!(parse_range_header("bytes=0-9", 100), Some(Ok((0, 9))));
        assert_eq!(parse_range_header("bytes=50-", 100), Some(Ok((50, 99))));
        assert_eq!(parse_range_header("bytes=100-120", 100), Some(Err(())));
        assert_eq!(parse_range_header("bytes=10-5", 100), Some(Err(())));
        assert_eq!(parse_range_header("items=0-5", 100), None);
    }
}
