use reqwest::header::{HeaderMap, HeaderName, HeaderValue, AUTHORIZATION, CONTENT_TYPE};
use reqwest::redirect::Policy;
use reqwest::{Client, Method, Url};
use serde::{Deserialize, Serialize};
use std::net::IpAddr;
use std::time::Duration;

const MAX_WEBDAV_BYTES: usize = 4 * 1024 * 1024;
const ALLOWED_METHODS: &[&str] = &["PROPFIND", "OPTIONS", "MKCOL", "GET", "PUT"];

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WebDavRequest {
    pub method: String,
    pub url: String,
    pub auth_header: String,
    pub depth: Option<String>,
    pub content_type: Option<String>,
    pub body: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WebDavResponse {
    pub status: u16,
    pub text: String,
}

fn is_private_or_loopback_host(host: &str) -> bool {
    let lower = host.trim_matches(|c| c == '[' || c == ']').to_ascii_lowercase();
    if lower == "localhost" || lower.ends_with(".local") {
        return true;
    }
    if let Ok(ip) = lower.parse::<IpAddr>() {
        return match ip {
            IpAddr::V4(v4) => {
                let [a, b, _, _] = v4.octets();
                a == 10 || a == 127 || (a == 172 && (16..=31).contains(&b)) || (a == 192 && b == 168)
            }
            IpAddr::V6(v6) => v6.is_loopback(),
        };
    }
    false
}

pub fn validate_webdav_method(raw: &str) -> Result<Method, String> {
    let upper = raw.trim().to_ascii_uppercase();
    if !ALLOWED_METHODS.contains(&upper.as_str()) {
        return Err("不支持的 WebDAV 方法".to_string());
    }
    Method::from_bytes(upper.as_bytes()).map_err(|_| "无效的 WebDAV 方法".to_string())
}

pub fn validate_webdav_url(raw: &str) -> Result<Url, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 2048 {
        return Err("无效的 WebDAV 目标地址".to_string());
    }
    let parsed = Url::parse(trimmed).map_err(|_| "无效的 WebDAV 目标地址".to_string())?;
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("请不要在服务器地址中嵌入账号或密码".to_string());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "WebDAV 主机名无效".to_string())?;
    if host == "0.0.0.0" || host == "[::]" || host == "::" {
        return Err("WebDAV 主机名无效".to_string());
    }
    match parsed.scheme() {
        "https" => Ok(parsed),
        "http" if is_private_or_loopback_host(host) => Ok(parsed),
        "http" => Err("公网 WebDAV 必须使用 HTTPS 加密连接（仅局域网或本机允许 HTTP）".to_string()),
        _ => Err("仅允许 HTTPS 或局域网 HTTP WebDAV 地址".to_string()),
    }
}

pub async fn execute_webdav_request(req: WebDavRequest) -> Result<WebDavResponse, String> {
    let method = validate_webdav_method(&req.method)?;
    let url = validate_webdav_url(&req.url)?;

    if req.auth_header.trim().is_empty()
        || req.auth_header.contains('\r')
        || req.auth_header.contains('\n')
    {
        return Err("WebDAV 认证头无效".to_string());
    }
    if let Some(ref body) = req.body {
        if body.len() > MAX_WEBDAV_BYTES {
            return Err("同步数据超出 4 MB 大小限制".to_string());
        }
    }

    let mut headers = HeaderMap::new();
    headers.insert(
        AUTHORIZATION,
        HeaderValue::from_str(req.auth_header.trim())
            .map_err(|_| "WebDAV 认证头格式无效".to_string())?,
    );
    if let Some(ref ct) = req.content_type {
        if !ct.trim().is_empty() {
            headers.insert(
                CONTENT_TYPE,
                HeaderValue::from_str(ct.trim())
                    .map_err(|_| "WebDAV Content-Type 无效".to_string())?,
            );
        }
    }
    if let Some(ref depth) = req.depth {
        let d = depth.trim();
        if d != "0" && d != "1" {
            return Err("WebDAV Depth 参数无效".to_string());
        }
        headers.insert(
            HeaderName::from_static("depth"),
            HeaderValue::from_str(d).map_err(|_| "WebDAV Depth 无效".to_string())?,
        );
    }

    let client = Client::builder()
        .redirect(Policy::none())
        .connect_timeout(Duration::from_secs(12))
        .timeout(Duration::from_secs(20))
        .user_agent("Hiyori-Desktop-WebDAV")
        .build()
        .map_err(|e| format!("初始化 WebDAV 客户端失败: {e}"))?;

    let mut builder = client.request(method, url).headers(headers);
    if let Some(body) = req.body {
        builder = builder.body(body);
    }

    let mut resp = builder
        .send()
        .await
        .map_err(|e| {
            if e.is_timeout() {
                "WebDAV 连接超时，请检查网络后重试".to_string()
            } else {
                format!("无法连接 WebDAV 服务器: {e}")
            }
        })?;

    let status = resp.status().as_u16();
    if let Some(cl) = resp.content_length() {
        if cl > MAX_WEBDAV_BYTES as u64 {
            return Err("云端同步文件超出 4 MB 限制".to_string());
        }
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| format!("读取 WebDAV 响应失败: {e}"))?
    {
        if bytes.len().saturating_add(chunk.len()) > MAX_WEBDAV_BYTES {
            return Err("云端同步文件超出 4 MB 限制".to_string());
        }
        bytes.extend_from_slice(&chunk);
    }
    let text = String::from_utf8_lossy(&bytes).into_owned();
    Ok(WebDavResponse { status, text })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_methods_strictly() {
        for ok in ["PROPFIND", "OPTIONS", "MKCOL", "GET", "PUT", "get", "propfind"] {
            assert!(validate_webdav_method(ok).is_ok(), "should allow {ok}");
        }
        for bad in ["DELETE", "POST", "PATCH", "TRACE", "CONNECT", ""] {
            assert!(validate_webdav_method(bad).is_err(), "should reject {bad}");
        }
    }

    #[test]
    fn validates_urls_and_blocks_ssrf_and_plaintext_public_http() {
        assert!(validate_webdav_url("https://dav.jianguoyun.com/dav/Hiyori/latest.json").is_ok());
        assert!(validate_webdav_url("http://192.168.1.50:8080/dav/").is_ok());
        assert!(validate_webdav_url("http://127.0.0.1:5288/dav/").is_ok());
        assert!(validate_webdav_url("http://nas.local/dav/").is_ok());

        for bad in [
            "",
            "http://dav.jianguoyun.com/dav/",
            "http://example.com/dav/",
            "http://169.254.169.254/latest/meta-data/",
            "http://100.64.0.1/dav/",
            "https://user:pass@dav.jianguoyun.com/dav/",
            "file:///etc/passwd",
            "ftp://dav.jianguoyun.com/dav/",
            "https://0.0.0.0/dav/",
        ] {
            assert!(validate_webdav_url(bad).is_err(), "should reject {bad}");
        }
    }

    #[test]
    fn executes_propfind_and_put_against_local_http_server() {
        let server = tiny_http::Server::http("127.0.0.1:0").expect("bind mock webdav");
        let port = server.server_addr().to_ip().expect("ip addr").port();
        let handle = std::thread::spawn(move || {
            for _ in 0..2 {
                let mut req = server.recv().expect("recv req");
                let method = req.method().as_str().to_string();
                let mut body = String::new();
                let _ = req.as_reader().read_to_string(&mut body);
                let resp = if method == "PROPFIND" {
                    tiny_http::Response::from_string("<multistatus/>").with_status_code(207)
                } else {
                    tiny_http::Response::from_string(body).with_status_code(201)
                };
                let _ = req.respond(resp);
            }
        });

        let prop = tauri::async_runtime::block_on(execute_webdav_request(WebDavRequest {
            method: "PROPFIND".to_string(),
            url: format!("http://127.0.0.1:{port}/dav/"),
            auth_header: "Basic dGVzdDp0ZXN0".to_string(),
            depth: Some("0".to_string()),
            content_type: None,
            body: None,
        }))
        .expect("PROPFIND ok");
        assert_eq!(prop.status, 207);

        let put = tauri::async_runtime::block_on(execute_webdav_request(WebDavRequest {
            method: "PUT".to_string(),
            url: format!("http://127.0.0.1:{port}/dav/latest.json"),
            auth_header: "Basic dGVzdDp0ZXN0".to_string(),
            depth: None,
            content_type: Some("application/json; charset=utf-8".to_string()),
            body: Some(r#"{"ok":true}"#.to_string()),
        }))
        .expect("PUT ok");
        assert_eq!(put.status, 201);
        assert_eq!(put.text, r#"{"ok":true}"#);

        handle.join().expect("mock server thread joined");
    }

    #[test]
    #[ignore]
    fn live_jianguoyun_propfind_when_env_provided() {
        let auth = std::env::var("HIYORI_TEST_DAV_AUTH").expect("set HIYORI_TEST_DAV_AUTH");
        let res = tauri::async_runtime::block_on(execute_webdav_request(WebDavRequest {
            method: "PROPFIND".to_string(),
            url: "https://dav.jianguoyun.com/dav/".to_string(),
            auth_header: auth,
            depth: Some("0".to_string()),
            content_type: None,
            body: None,
        }))
        .expect("live Jianguoyun PROPFIND");
        assert_eq!(res.status, 207);
    }
}
