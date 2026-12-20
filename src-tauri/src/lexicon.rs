use flate2::read::GzDecoder;
use rusqlite::types::{ToSqlOutput, Value as SqlValue, ValueRef};
use rusqlite::{params_from_iter, Connection, OpenFlags};
use serde_json::{Map, Number, Value};
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

pub const STATEMENT_EXACT: &str = "select words.* from terms join words using(id) where term=? and kind=? order by level desc,word=? desc,rank limit 24";
pub const STATEMENT_CONTRAST: &str = "select summary,ids from contrast where cn=?";
pub const STATEMENT_WORD: &str = "select * from words where id=?";
pub const STATEMENT_PREFIX: &str = "select words.* from terms join words using(id) where term>=? and term<? order by length(term),level desc,rank limit 32";
pub const STATEMENT_SENSES: &str = "select * from words where instr(senses,?) order by rank limit 12";
pub const STATEMENT_NOTES: &str = "select info from notes where id=?";
pub const STATEMENT_KANJI: &str = "select info from kanji where literal=?";

fn lookup_sql(key: &str) -> Option<&'static str> {
    match key {
        "exact" => Some(STATEMENT_EXACT),
        "contrast" => Some(STATEMENT_CONTRAST),
        "word" => Some(STATEMENT_WORD),
        "prefix" => Some(STATEMENT_PREFIX),
        "senses" => Some(STATEMENT_SENSES),
        "notes" => Some(STATEMENT_NOTES),
        "kanji" => Some(STATEMENT_KANJI),
        _ => None,
    }
}

struct LexiconInner {
    gz_path: Option<PathBuf>,
    cache_dir: PathBuf,
    conn: Mutex<Option<Connection>>,
}

#[derive(Clone)]
pub struct LexiconState {
    inner: Arc<LexiconInner>,
}

impl LexiconState {
    pub fn new(resource_dir: Option<PathBuf>, cache_dir: PathBuf) -> Self {
        let mut candidates = Vec::new();
        if let Some(dir) = resource_dir {
            candidates.push(dir.join("lexicon").join("ja-zh.sqlite.gz"));
        }
        let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        candidates.push(manifest_dir.join("..").join("lexicon").join("ja-zh.sqlite.gz"));

        let gz_path = candidates.into_iter().find(|p| p.is_file());
        Self {
            inner: Arc::new(LexiconInner {
                gz_path,
                cache_dir,
                conn: Mutex::new(None),
            }),
        }
    }

    #[cfg(test)]
    pub fn with_paths(gz_path: PathBuf, cache_dir: PathBuf) -> Self {
        Self {
            inner: Arc::new(LexiconInner {
                gz_path: Some(gz_path),
                cache_dir,
                conn: Mutex::new(None),
            }),
        }
    }

    fn ensure_database(&self) -> Result<PathBuf, String> {
        let gz_path = self
            .inner
            .gz_path
            .as_ref()
            .ok_or_else(|| "未找到离线词典文件 ja-zh.sqlite.gz".to_string())?;
        fs::create_dir_all(&self.inner.cache_dir)
            .map_err(|e| format!("无法创建词典缓存目录: {}", e))?;

        let version = sha256_file(gz_path)
            .map_err(|e| format!("无法校验词典文件: {}", e))?;
        let target = self
            .inner
            .cache_dir
            .join(format!("dictionary-{}.sqlite", version));

        if target.is_file() {
            if let Ok(check) = open_readonly(&target) {
                if check
                    .prepare("SELECT id FROM words LIMIT 1")
                    .and_then(|mut stmt| stmt.exists([]))
                    .is_ok()
                {
                    return Ok(target);
                }
            }
            let _ = fs::remove_file(&target);
        }

        let tmp = self
            .inner
            .cache_dir
            .join(format!("dictionary-{}.tmp", std::process::id()));
        let extract_result = (|| -> Result<(), String> {
            let file = File::open(gz_path).map_err(|e| format!("打开词典压缩包失败: {}", e))?;
            let mut decoder = GzDecoder::new(file);
            let mut out = File::create(&tmp).map_err(|e| format!("创建临时词典失败: {}", e))?;
            io::copy(&mut decoder, &mut out).map_err(|e| format!("解压离线词典失败: {}", e))?;
            drop(out);

            let check = open_readonly(&tmp).map_err(|e| format!("验证词典失败: {}", e))?;
            check
                .prepare("SELECT id FROM words LIMIT 1")
                .and_then(|mut stmt| stmt.exists([]))
                .map_err(|e| format!("词典表校验失败: {}", e))?;
            drop(check);

            fs::rename(&tmp, &target).map_err(|e| format!("写入词典缓存失败: {}", e))?;
            Ok(())
        })();

        if extract_result.is_err() {
            let _ = fs::remove_file(&tmp);
            extract_result?;
        }

        if let Ok(entries) = fs::read_dir(&self.inner.cache_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path == target {
                    continue;
                }
                if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                    if name.starts_with("dictionary-") && name.ends_with(".sqlite") {
                        let _ = fs::remove_file(path);
                    }
                }
            }
        }

        Ok(target)
    }

    pub fn query_batch(
        &self,
        requests: Vec<Vec<Value>>,
    ) -> Result<Vec<Vec<Map<String, Value>>>, String> {
        if requests.len() > 128 {
            return Err("查询批次超过上限".to_string());
        }

        let mut guard = self
            .inner
            .conn
            .lock()
            .map_err(|_| "词典锁异常".to_string())?;
        if guard.is_none() {
            let db_path = self.ensure_database()?;
            let conn = open_readonly(&db_path).map_err(|e| format!("打开词典失败: {}", e))?;
            *guard = Some(conn);
        }
        let conn = guard.as_ref().ok_or_else(|| "词典尚未初始化".to_string())?;

        let mut batch_rows = Vec::with_capacity(requests.len());
        for request in requests {
            let key = request
                .first()
                .and_then(|v| v.as_str())
                .ok_or_else(|| "查询语句名无效".to_string())?;
            let sql = lookup_sql(key).ok_or_else(|| format!("不支持的词典查询: {}", key))?;
            let params: Vec<SqlParam> = request.iter().skip(1).map(json_to_sql).collect();

            let mut stmt = conn
                .prepare_cached(sql)
                .map_err(|e| format!("准备查询失败: {}", e))?;
            let column_names: Vec<String> = stmt
                .column_names()
                .into_iter()
                .map(|s| s.to_string())
                .collect();

            let mut rows_iter = stmt
                .query(params_from_iter(params.iter()))
                .map_err(|e| format!("执行查询失败: {}", e))?;

            let mut rows = Vec::new();
            while let Some(row) = rows_iter
                .next()
                .map_err(|e| format!("读取查询结果失败: {}", e))?
            {
                let mut map = Map::with_capacity(column_names.len());
                for (i, col_name) in column_names.iter().enumerate() {
                    let val = match row.get_ref(i).map_err(|e| format!("读取字段失败: {}", e))? {
                        ValueRef::Null => Value::Null,
                        ValueRef::Integer(n) => Value::Number(Number::from(n)),
                        ValueRef::Real(f) => Number::from_f64(f)
                            .map(Value::Number)
                            .unwrap_or(Value::Null),
                        ValueRef::Text(bytes) => {
                            Value::String(String::from_utf8_lossy(bytes).into_owned())
                        }
                        ValueRef::Blob(bytes) => Value::Array(
                            bytes.iter().map(|b| Value::Number(Number::from(*b))).collect(),
                        ),
                    };
                    map.insert(col_name.clone(), val);
                }
                rows.push(map);
            }
            batch_rows.push(rows);
        }

        Ok(batch_rows)
    }
}

enum SqlParam {
    Null,
    Integer(i64),
    Real(f64),
    Text(String),
}

impl rusqlite::ToSql for SqlParam {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        let value = match self {
            SqlParam::Null => SqlValue::Null,
            SqlParam::Integer(n) => SqlValue::Integer(*n),
            SqlParam::Real(f) => SqlValue::Real(*f),
            SqlParam::Text(s) => SqlValue::Text(s.clone()),
        };
        Ok(ToSqlOutput::Owned(value))
    }
}

fn json_to_sql(value: &Value) -> SqlParam {
    match value {
        Value::Null => SqlParam::Null,
        Value::Bool(b) => SqlParam::Integer(if *b { 1 } else { 0 }),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                SqlParam::Integer(i)
            } else if let Some(f) = n.as_f64() {
                SqlParam::Real(f)
            } else {
                SqlParam::Text(n.to_string())
            }
        }
        Value::String(s) => SqlParam::Text(s.clone()),
        other => SqlParam::Text(other.to_string()),
    }
}

fn open_readonly(path: &Path) -> rusqlite::Result<Connection> {
    Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
}

fn sha256_file(path: &Path) -> io::Result<String> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn queries_real_bundled_lexicon() {
        let gz = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("lexicon")
            .join("ja-zh.sqlite.gz");
        assert!(gz.is_file(), "lexicon/ja-zh.sqlite.gz must exist for test");

        let cache_dir = std::env::temp_dir().join(format!(
            "hiyori-lexicon-test-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&cache_dir);

        let state = LexiconState::with_paths(gz, cache_dir.clone());
        let results = state
            .query_batch(vec![vec![
                Value::String("exact".to_string()),
                Value::String("食べる".to_string()),
                Value::Number(Number::from(0)),
                Value::String("食べる".to_string()),
            ]])
            .expect("query_batch should succeed");

        assert_eq!(results.len(), 1);
        let first_query = &results[0];
        assert!(!first_query.is_empty(), "should find 食べる");
        assert!(first_query.iter().any(|row| {
            row.get("word").and_then(|v| v.as_str()) == Some("食べる")
        }));

        let bad = state.query_batch(vec![vec![Value::String("drop_table".to_string())]]);
        assert!(bad.is_err(), "unknown statement key must be rejected");

        let _ = fs::remove_dir_all(&cache_dir);
    }
}
