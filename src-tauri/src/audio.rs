use rand::RngCore;
use sha2::{Digest, Sha256};
use std::collections::{HashMap, VecDeque};
use std::fs::{self, File};
use std::io::{self, Cursor, Read};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::SystemTime;
use tiny_http::{Header, Method, Response, Server, StatusCode};

// Legacy recordings share this exact block of 44 silent MPEG-2 frames.
const SILENT_PADDING: usize = 44 * 240;
const SILENT_FINGERPRINT: &str =
    "5432ba26f0320f16386b3e9367b61f6cf8da55ee20ffd5154c71e632f1627ba6";
const WORKER_COUNT: usize = 6;
const MAX_CACHE_ENTRIES: usize = 64;
const MAX_CACHE_BYTES: usize = 4 * 1024 * 1024;

struct CachedClip {
    file_len: u64,
    modified: Option<SystemTime>,
    data: Arc<Vec<u8>>,
}

#[derive(Default)]
struct AudioCache {
    entries: HashMap<PathBuf, CachedClip>,
    order: VecDeque<PathBuf>,
    total_bytes: usize,
}

impl AudioCache {
    fn get_if_fresh(&self, path: &Path, file_len: u64, modified: Option<SystemTime>) -> Option<Arc<Vec<u8>>> {
        let entry = self.entries.get(path)?;
        if entry.file_len == file_len && entry.modified == modified {
            Some(Arc::clone(&entry.data))
        } else {
            None
        }
    }

    fn insert(&mut self, path: PathBuf, file_len: u64, modified: Option<SystemTime>, data: Arc<Vec<u8>>) {
        let clip_len = data.len();
        if clip_len > MAX_CACHE_BYTES / 2 {
            return;
        }
        if let Some(old) = self.entries.remove(&path) {
            self.total_bytes = self.total_bytes.saturating_sub(old.data.len());
            self.order.retain(|p| p != &path);
        }
        while self.entries.len() >= MAX_CACHE_ENTRIES
            || self.total_bytes.saturating_add(clip_len) > MAX_CACHE_BYTES
        {
            let Some(evict) = self.order.pop_front() else {
                break;
            };
            if let Some(removed) = self.entries.remove(&evict) {
                self.total_bytes = self.total_bytes.saturating_sub(removed.data.len());
            }
        }
        self.total_bytes = self.total_bytes.saturating_add(clip_len);
        self.order.push_back(path.clone());
        self.entries.insert(
            path,
            CachedClip {
                file_len,
                modified,
                data,
            },
        );
    }
}

struct ArcSliceReader {
    buf: Arc<Vec<u8>>,
    pos: usize,
    end: usize,
}

impl Read for ArcSliceReader {
    fn read(&mut self, out: &mut [u8]) -> io::Result<usize> {
        if self.pos >= self.end {
            return Ok(0);
        }
        let n = out.len().min(self.end - self.pos);
        out[..n].copy_from_slice(&self.buf[self.pos..self.pos + n]);
        self.pos += n;
        Ok(n)
    }
}

fn load_cached_audio(cache: &Mutex<AudioCache>, path: &Path) -> io::Result<Arc<Vec<u8>>> {
    let meta = fs::metadata(path)?;
    let file_len = meta.len();
    let modified = meta.modified().ok();
    if let Ok(guard) = cache.lock() {
        if let Some(hit) = guard.get_if_fresh(path, file_len, modified) {
            return Ok(hit);
        }
    }
    let raw = fs::read(path)?;
    let trimmed = speech_bytes(&raw);
    let data = if trimmed.len() == raw.len() {
        Arc::new(raw)
    } else {
        Arc::new(trimmed.to_vec())
    };
    if let Ok(mut guard) = cache.lock() {
        guard.insert(path.to_path_buf(), file_len, modified, Arc::clone(&data));
    }
    Ok(data)
}

fn cached_or_disk_audio_len(cache: &Mutex<AudioCache>, path: &Path) -> io::Result<usize> {
    let meta = fs::metadata(path)?;
    let file_len = meta.len();
    let modified = meta.modified().ok();
    if let Ok(guard) = cache.lock() {
        if let Some(hit) = guard.get_if_fresh(path, file_len, modified) {
            return Ok(hit.len());
        }
    }
    speech_file_len(path)
}

fn has_silent_fingerprint(prefix: &[u8]) -> bool {
    let mut hasher = Sha256::new();
    hasher.update(prefix);
    hex::encode(hasher.finalize()) == SILENT_FINGERPRINT
}

pub fn speech_bytes(bytes: &[u8]) -> &[u8] {
    if bytes.len() <= SILENT_PADDING {
        return bytes;
    }
    if has_silent_fingerprint(&bytes[..SILENT_PADDING]) {
        &bytes[SILENT_PADDING..]
    } else {
        bytes
    }
}

fn speech_file_len(path: &Path) -> io::Result<usize> {
    let mut file = File::open(path)?;
    let len = usize::try_from(file.metadata()?.len()).unwrap_or(0);
    if len <= SILENT_PADDING {
        return Ok(len);
    }
    let mut prefix = vec![0u8; SILENT_PADDING];
    file.read_exact(&mut prefix)?;
    if has_silent_fingerprint(&prefix) {
        Ok(len - SILENT_PADDING)
    } else {
        Ok(len)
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
    let sbv2_candidate = || {
        roots
            .sbv2_cache_voices
            .as_ref()
            .map(|p| p.join(actor).join(&filename))
    };
    let candidates = [
        roots
            .app_data_voices
            .as_ref()
            .map(|p| p.join(actor).join(&filename)),
        roots.sbv2_override.then(sbv2_candidate).flatten(),
        roots
            .resource_voices
            .as_ref()
            .map(|p| p.join(actor).join(&filename)),
        roots
            .dev_assets_voices
            .as_ref()
            .map(|p| p.join(actor).join(&filename)),
        (!roots.sbv2_override).then(sbv2_candidate).flatten(),
    ];
    candidates
        .into_iter()
        .flatten()
        .find(|candidate| candidate.is_file())
}

fn parse_range_header(value: &str, total: usize) -> Option<Result<(usize, usize), ()>> {
    let spec = value.trim().strip_prefix("bytes=")?;
    let (start_s, end_s) = spec.split_once('-')?;
    if !start_s.bytes().all(|b| b.is_ascii_digit()) || !end_s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if start_s.is_empty() {
        if end_s.is_empty() {
            return None;
        }
        if total == 0 {
            return Some(Err(()));
        }
        let suffix: usize = end_s.parse().unwrap_or(usize::MAX);
        if suffix == 0 {
            return Some(Err(()));
        }
        let start = total.saturating_sub(suffix);
        return Some(Ok((start, total - 1)));
    }
    if total == 0 {
        return Some(Err(()));
    }
    let Ok(start) = start_s.parse::<usize>() else {
        return Some(Err(()));
    };
    let end: usize = if end_s.is_empty() {
        total - 1
    } else {
        end_s.parse::<usize>().unwrap_or(usize::MAX).min(total - 1)
    };
    if start > end || start >= total {
        Some(Err(()))
    } else {
        Some(Ok((start, end)))
    }
}

fn is_trusted_origin(origin: &str) -> bool {
    let lower = origin.trim().to_ascii_lowercase();
    if matches!(
        lower.as_str(),
        "tauri://localhost" | "http://tauri.localhost" | "https://tauri.localhost"
    ) {
        return true;
    }
    let Some(rest) = lower
        .strip_prefix("http://")
        .or_else(|| lower.strip_prefix("https://"))
    else {
        return false;
    };
    let host_port = rest.split('/').next().unwrap_or("");
    let host = if let Some(after) = host_port.strip_prefix('[') {
        after.split(']').next().unwrap_or("")
    } else {
        host_port.split(':').next().unwrap_or("")
    };
    matches!(host, "localhost" | "127.0.0.1" | "::1")
}

struct VoiceRoots {
    app_data_voices: Option<PathBuf>,
    resource_voices: Option<PathBuf>,
    dev_assets_voices: Option<PathBuf>,
    sbv2_cache_voices: Option<PathBuf>,
    sbv2_override: bool,
}

pub struct AudioServer {
    base_url: String,
    server: Arc<Server>,
    stop_flag: Arc<AtomicBool>,
    handles: Vec<JoinHandle<()>>,
}

impl AudioServer {
    pub fn start(
        resource_dir: Option<PathBuf>,
        app_data_dir: Option<PathBuf>,
    ) -> Result<Self, String> {
        #[cfg(debug_assertions)]
        let (dev_assets_voices, sbv2_cache_voices, sbv2_override) = {
            let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
            let dev_assets = repo_root.join("assets").join("voices");
            let sbv2_cache = repo_root.join(".sbv2").join("cache");
            let override_env = std::env::var("HIYORI_SBV2_CACHE").as_deref() == Ok("1");
            (
                dev_assets.is_dir().then_some(dev_assets),
                sbv2_cache.is_dir().then_some(sbv2_cache),
                override_env,
            )
        };
        #[cfg(not(debug_assertions))]
        let (dev_assets_voices, sbv2_cache_voices, sbv2_override): (
            Option<PathBuf>,
            Option<PathBuf>,
            bool,
        ) = (None, None, false);

        let roots = VoiceRoots {
            app_data_voices: app_data_dir.map(|d| d.join("voices")),
            resource_voices: resource_dir.map(|d| d.join("voices")),
            dev_assets_voices,
            sbv2_cache_voices,
            sbv2_override,
        };
        Self::start_with_roots(roots)
    }

    fn start_with_roots(roots: VoiceRoots) -> Result<Self, String> {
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

        let roots = Arc::new(roots);
        let cache = Arc::new(Mutex::new(AudioCache::default()));
        let stop_flag = Arc::new(AtomicBool::new(false));
        let mut handles = Vec::with_capacity(WORKER_COUNT);

        for _ in 0..WORKER_COUNT {
            let server_bg = Arc::clone(&server);
            let roots_bg = Arc::clone(&roots);
            let cache_bg = Arc::clone(&cache);
            let stop_bg = Arc::clone(&stop_flag);
            let token_bg = token.clone();
            handles.push(thread::spawn(move || {
                while !stop_bg.load(Ordering::Acquire) {
                    let Ok(request) = server_bg.recv() else {
                        break;
                    };
                    if stop_bg.load(Ordering::Acquire) {
                        let _ = request.respond(Response::empty(StatusCode(503)));
                        break;
                    }
                    handle_audio_request(request, &roots_bg, &cache_bg, &token_bg);
                }
            }));
        }

        Ok(Self {
            base_url,
            server,
            stop_flag,
            handles,
        })
    }

    pub fn base_url(&self) -> &str {
        &self.base_url
    }

    pub fn stop(&self) {
        self.stop_flag.store(true, Ordering::Release);
        for _ in 0..WORKER_COUNT {
            self.server.unblock();
        }
    }
}

impl Drop for AudioServer {
    fn drop(&mut self) {
        self.stop();
        for handle in self.handles.drain(..) {
            let _ = handle.join();
        }
    }
}

fn attach_cors<R: Read>(mut resp: Response<R>, origin: Option<&str>) -> Response<R> {
    if let Some(orig) = origin {
        if is_trusted_origin(orig) {
            resp = resp
                .with_header(header("Access-Control-Allow-Origin", orig))
                .with_header(header("Vary", "Origin"));
        }
    }
    resp
}

fn handle_audio_request(
    request: tiny_http::Request,
    roots: &VoiceRoots,
    cache: &Mutex<AudioCache>,
    token: &str,
) {
    let origin = request
        .headers()
        .iter()
        .find(|h| h.field.equiv("Origin"))
        .map(|h| h.value.as_str().to_string());

    if let Some(ref orig) = origin {
        if !is_trusted_origin(orig) {
            let _ = request.respond(Response::empty(StatusCode(403)));
            return;
        }
    }

    let method = request.method().clone();
    if method == Method::Options {
        let resp = attach_cors(Response::empty(StatusCode(204)), origin.as_deref())
            .with_header(header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS"))
            .with_header(header("Access-Control-Allow-Headers", "Range"));
        let _ = request.respond(resp);
        return;
    }
    if method != Method::Get && method != Method::Head {
        let _ = request.respond(attach_cors(
            Response::empty(StatusCode(405)),
            origin.as_deref(),
        ));
        return;
    }
    let Some((actor, clip)) = parse_voice_path(request.url(), token) else {
        let _ = request.respond(attach_cors(
            Response::empty(StatusCode(404)),
            origin.as_deref(),
        ));
        return;
    };
    let Some(file_path) = resolve_voice_file(roots, &actor, &clip) else {
        let _ = request.respond(attach_cors(
            Response::empty(StatusCode(404)),
            origin.as_deref(),
        ));
        return;
    };

    let range_header = request
        .headers()
        .iter()
        .find(|h| h.field.equiv("Range"))
        .map(|h| h.value.as_str().to_string());

    if method == Method::Head {
        let Ok(total) = cached_or_disk_audio_len(cache, &file_path) else {
            let _ = request.respond(attach_cors(
                Response::empty(StatusCode(404)),
                origin.as_deref(),
            ));
            return;
        };
        let (status, length, content_range) = match resolve_range(range_header.as_deref(), total) {
            Ok((st, start, end, cr)) => {
                let len = if total == 0 { 0 } else { end - start + 1 };
                (st, len, cr)
            }
            Err(()) => {
                let resp = attach_cors(Response::empty(StatusCode(416)), origin.as_deref())
                    .with_header(header("Content-Range", &format!("bytes */{}", total)));
                let _ = request.respond(resp);
                return;
            }
        };
        let mut resp = Response::new(
            StatusCode(status),
            Vec::new(),
            Cursor::new(Vec::<u8>::new()),
            Some(length),
            None,
        );
        resp = attach_cors(resp, origin.as_deref())
            .with_header(header("Content-Type", "audio/mpeg"))
            .with_header(header("Accept-Ranges", "bytes"))
            .with_header(header("Cache-Control", "no-store"));
        if let Some(cr) = content_range {
            resp = resp.with_header(header("Content-Range", &cr));
        }
        let _ = request.respond(resp);
        return;
    }

    let Ok(audio) = load_cached_audio(cache, &file_path) else {
        let _ = request.respond(attach_cors(
            Response::empty(StatusCode(404)),
            origin.as_deref(),
        ));
        return;
    };
    let total = audio.len();

    let (status, start, end, content_range) = match resolve_range(range_header.as_deref(), total) {
        Ok(tuple) => tuple,
        Err(()) => {
            let resp = attach_cors(Response::empty(StatusCode(416)), origin.as_deref())
                .with_header(header("Content-Range", &format!("bytes */{}", total)));
            let _ = request.respond(resp);
            return;
        }
    };

    let (slice_start, slice_end) = if total == 0 {
        (0, 0)
    } else {
        (start, end + 1)
    };
    let length = slice_end - slice_start;

    let reader = ArcSliceReader {
        buf: audio,
        pos: slice_start,
        end: slice_end,
    };
    let mut resp = Response::new(StatusCode(status), Vec::new(), reader, Some(length), None);
    resp = attach_cors(resp, origin.as_deref())
        .with_header(header("Content-Type", "audio/mpeg"))
        .with_header(header("Accept-Ranges", "bytes"))
        .with_header(header("Cache-Control", "no-store"));
    if let Some(cr) = content_range {
        resp = resp.with_header(header("Content-Range", &cr));
    }
    let _ = request.respond(resp);
}

#[allow(clippy::type_complexity)]
fn resolve_range(
    raw_range: Option<&str>,
    total: usize,
) -> Result<(u16, usize, usize, Option<String>), ()> {
    if let Some(raw) = raw_range {
        match parse_range_header(raw, total) {
            Some(Ok((s, e))) => Ok((206u16, s, e, Some(format!("bytes {}-{}/{}", s, e, total)))),
            Some(Err(())) => Err(()),
            None => Ok((200u16, 0, total.saturating_sub(1), None)),
        }
    } else {
        Ok((200u16, 0, total.saturating_sub(1), None))
    }
}

fn header(name: &str, value: &str) -> Header {
    Header::from_bytes(name.as_bytes(), value.as_bytes()).expect("valid HTTP header")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::net::TcpStream;

    fn http_raw(port: u16, req: &str) -> Vec<u8> {
        let mut stream = TcpStream::connect(format!("127.0.0.1:{}", port)).unwrap();
        stream.write_all(req.as_bytes()).unwrap();
        let mut buf = Vec::new();
        stream.read_to_end(&mut buf).unwrap();
        buf
    }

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
            let bytes = fs::read(&sample).unwrap();
            let trimmed = speech_bytes(&bytes);
            assert!(trimmed.len() == bytes.len() || trimmed.len() == bytes.len() - SILENT_PADDING);
            assert_eq!(speech_file_len(&sample).unwrap(), trimmed.len());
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
            parse_voice_path(
                "/abcdef0123456789/assets/voices/14/s1-2.mp3?intonation=1",
                token
            ),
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
            parse_voice_path(
                "/abcdef0123456789/assets/voices/2/g12-4.mp3?intonation=1",
                token
            ),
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
        assert_eq!(
            parse_voice_path("/wrongtoken/assets/voices/0/k0-0.mp3", token),
            None
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/../0/k0-0.mp3", token),
            None
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/0/../../secret.mp3", token),
            None
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/1234/k0-0.mp3", token),
            None
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/0/sub/k0-0.mp3", token),
            None
        );
        assert_eq!(
            parse_voice_path("/abcdef0123456789/assets/voices/0/evil.mp3", token),
            None
        );
    }

    #[test]
    fn resolve_voice_file_prefers_app_data_resources_and_sbv2() {
        let base =
            std::env::temp_dir().join(format!("hiyori-audio-priority-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let app_dir = base.join("app_data");
        let res_dir = base.join("resources");
        let dev_dir = base.join("dev_assets");
        let sbv_dir = base.join("sbv2_cache");
        for dir in [&app_dir, &res_dir, &dev_dir, &sbv_dir] {
            fs::create_dir_all(dir.join("2")).unwrap();
        }
        let app_file = app_dir.join("2").join("w8075.mp3");
        let res_file = res_dir.join("2").join("w8075.mp3");
        let dev_file = dev_dir.join("2").join("w8075.mp3");
        let sbv_file = sbv_dir.join("2").join("w8075.mp3");
        fs::write(&sbv_file, b"sbv").unwrap();

        let mut roots = VoiceRoots {
            app_data_voices: Some(app_dir.clone()),
            resource_voices: Some(res_dir.clone()),
            dev_assets_voices: Some(dev_dir.clone()),
            sbv2_cache_voices: Some(sbv_dir.clone()),
            sbv2_override: false,
        };
        assert_eq!(resolve_voice_file(&roots, "2", "w8075"), Some(sbv_file.clone()));

        fs::write(&dev_file, b"dev").unwrap();
        assert_eq!(resolve_voice_file(&roots, "2", "w8075"), Some(dev_file));

        roots.sbv2_override = true;
        assert_eq!(resolve_voice_file(&roots, "2", "w8075"), Some(sbv_file));

        roots.sbv2_override = false;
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
        assert_eq!(parse_range_header("bytes=-10", 100), Some(Ok((90, 99))));
        assert_eq!(parse_range_header("bytes=-500", 100), Some(Ok((0, 99))));
        assert_eq!(parse_range_header("bytes=-0", 100), Some(Err(())));
        assert_eq!(parse_range_header("bytes=100-120", 100), Some(Err(())));
        assert_eq!(parse_range_header("bytes=10-5", 100), Some(Err(())));
        assert_eq!(
            parse_range_header("bytes=999999999999999999999999-", 100),
            Some(Err(()))
        );
        assert_eq!(parse_range_header("bytes=0-5", 0), Some(Err(())));
        assert_eq!(parse_range_header("items=0-5", 100), None);
    }

    #[test]
    fn audio_server_http_get_head_range_and_cors() {
        let base = std::env::temp_dir().join(format!("hiyori-audio-http-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(base.join("2")).unwrap();
        let payload = b"0123456789abcdefghij";
        fs::write(base.join("2").join("w1.mp3"), payload).unwrap();

        let server = AudioServer::start_with_roots(VoiceRoots {
            app_data_voices: Some(base.clone()),
            resource_voices: None,
            dev_assets_voices: None,
            sbv2_cache_voices: None,
            sbv2_override: false,
        })
        .unwrap();

        let url = server.base_url().strip_prefix("http://127.0.0.1:").unwrap();
        let (port_s, token) = url.split_once('/').unwrap();
        let port: u16 = port_s.parse().unwrap();

        // 1. Full GET 200
        let raw = http_raw(
            port,
            &format!(
                "GET /{}/assets/voices/2/w1.mp3 HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nOrigin: tauri://localhost\r\nConnection: close\r\n\r\n",
                token, port
            ),
        );
        let text = String::from_utf8_lossy(&raw);
        assert!(text.starts_with("HTTP/1.1 200"));
        assert!(text.contains("Access-Control-Allow-Origin: tauri://localhost"));
        assert!(text.ends_with("0123456789abcdefghij"));

        // 2. Suffix range GET 206
        let raw = http_raw(
            port,
            &format!(
                "GET /{}/assets/voices/2/w1.mp3 HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nRange: bytes=-5\r\nConnection: close\r\n\r\n",
                token, port
            ),
        );
        let text = String::from_utf8_lossy(&raw);
        assert!(text.starts_with("HTTP/1.1 206"));
        assert!(text.contains("Content-Range: bytes 15-19/20"));
        assert!(text.ends_with("fghij"));

        // 3. HEAD returns Content-Length without body
        let raw = http_raw(
            port,
            &format!(
                "HEAD /{}/assets/voices/2/w1.mp3 HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\n\r\n",
                token, port
            ),
        );
        let text = String::from_utf8_lossy(&raw);
        assert!(text.starts_with("HTTP/1.1 200"));
        assert!(text.contains("Content-Length: 20"));
        assert!(text.ends_with("\r\n\r\n"));

        // 4. Invalid range 416
        let raw = http_raw(
            port,
            &format!(
                "GET /{}/assets/voices/2/w1.mp3 HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nRange: bytes=99-105\r\nConnection: close\r\n\r\n",
                token, port
            ),
        );
        assert!(String::from_utf8_lossy(&raw).starts_with("HTTP/1.1 416"));

        // 5. Untrusted external origin rejected 403
        let raw = http_raw(
            port,
            &format!(
                "GET /{}/assets/voices/2/w1.mp3 HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nOrigin: https://evil.example\r\nConnection: close\r\n\r\n",
                token, port
            ),
        );
        assert!(String::from_utf8_lossy(&raw).starts_with("HTTP/1.1 403"));

        drop(server);
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn audio_server_handles_concurrent_requests_and_cache_invalidation() {
        let base =
            std::env::temp_dir().join(format!("hiyori-audio-conc-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(base.join("2")).unwrap();
        let file_path = base.join("2").join("w2.mp3");
        fs::write(&file_path, b"hello-concurrent-audio").unwrap();

        let server = AudioServer::start_with_roots(VoiceRoots {
            app_data_voices: Some(base.clone()),
            resource_voices: None,
            dev_assets_voices: None,
            sbv2_cache_voices: None,
            sbv2_override: false,
        })
        .unwrap();

        let url = server.base_url().strip_prefix("http://127.0.0.1:").unwrap();
        let (port_s, token) = url.split_once('/').unwrap();
        let port: u16 = port_s.parse().unwrap();

        let mut threads = Vec::new();
        for idx in 0..12 {
            let tok = token.to_string();
            threads.push(thread::spawn(move || {
                let req = if idx % 3 == 0 {
                    format!(
                        "HEAD /{}/assets/voices/2/w2.mp3 HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\n\r\n",
                        tok, port
                    )
                } else if idx % 3 == 1 {
                    format!(
                        "GET /{}/assets/voices/2/w2.mp3 HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nRange: bytes=0-4\r\nConnection: close\r\n\r\n",
                        tok, port
                    )
                } else {
                    format!(
                        "GET /{}/assets/voices/2/w2.mp3 HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\n\r\n",
                        tok, port
                    )
                };
                let raw = http_raw(port, &req);
                let text = String::from_utf8_lossy(&raw).into_owned();
                (idx % 3, text)
            }));
        }

        for t in threads {
            let (kind, text) = t.join().unwrap();
            match kind {
                0 => {
                    assert!(text.starts_with("HTTP/1.1 200"));
                    assert!(text.contains("Content-Length: 22"));
                }
                1 => {
                    assert!(text.starts_with("HTTP/1.1 206"));
                    assert!(text.ends_with("hello"));
                }
                _ => {
                    assert!(text.starts_with("HTTP/1.1 200"));
                    assert!(text.ends_with("hello-concurrent-audio"));
                }
            }
        }

        // Updating file size on disk must immediately invalidate cached clip
        fs::write(&file_path, b"updated-payload-bytes-12345").unwrap();
        let raw = http_raw(
            port,
            &format!(
                "GET /{}/assets/voices/2/w2.mp3 HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\n\r\n",
                token, port
            ),
        );
        assert!(String::from_utf8_lossy(&raw).ends_with("updated-payload-bytes-12345"));

        drop(server);
        let _ = fs::remove_dir_all(&base);
    }
}
