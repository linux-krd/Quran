// Quran app backend: SQLite (settings, favourites, download cache) + HTTP fetch with cache.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use rusqlite::{params, Connection};
use std::{collections::HashMap, sync::Mutex};
use tauri::{ipc::Response, Manager, State};

struct Db(Mutex<Connection>);
struct Net(reqwest::Client);
struct LogPath(std::path::PathBuf);

fn init(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(
        "PRAGMA journal_mode=WAL;
         CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS cache(
             url TEXT PRIMARY KEY, body BLOB NOT NULL,
             saved INTEGER NOT NULL DEFAULT (strftime('%s','now')));
         CREATE TABLE IF NOT EXISTS favourites(
             surah INTEGER NOT NULL, ayah INTEGER NOT NULL, note TEXT,
             created INTEGER NOT NULL DEFAULT (strftime('%s','now')),
             PRIMARY KEY(surah, ayah));",
    )
}

fn log_to(path: &std::path::Path, text: &str) {
    use std::io::Write;
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(f, "[{secs}] {text}");
    }
}

/// JavaScript errors end up in <app data>/app.log (also Rust panics), so a crash leaves a trace.
#[tauri::command]
fn log_line(path: State<LogPath>, text: String) -> Result<(), String> {
    log_to(&path.0, &text);
    Ok(())
}

fn err<E: std::fmt::Display>(e: E) -> String { e.to_string() }

/// "outer error ← inner cause ← ..." so TLS / DNS problems are visible in the UI
fn chain(e: &(dyn std::error::Error + 'static)) -> String {
    let mut s = e.to_string();
    let mut c = e.source();
    while let Some(x) = c {
        s.push_str(" ← ");
        s.push_str(&x.to_string());
        c = x.source();
    }
    s
}

fn store(db: &Db, url: &str, body: &[u8]) -> Result<(), String> {
    let c = db.0.lock().map_err(err)?;
    c.execute("INSERT OR REPLACE INTO cache(url, body) VALUES(?1, ?2)", params![url, body]).map_err(err)?;
    Ok(())
}

fn cache_lookup(db: &Db, url: &str) -> Result<Option<Vec<u8>>, String> {
    let c = db.0.lock().map_err(err)?;
    let mut st = c.prepare_cached("SELECT body FROM cache WHERE url=?1").map_err(err)?;
    let mut rows = st.query(params![url]).map_err(err)?;
    Ok(match rows.next().map_err(err)? {
        Some(r) => Some(r.get::<_, Vec<u8>>(0).map_err(err)?),
        None => None,
    })
}

#[tauri::command]
fn settings_all(db: State<Db>) -> Result<HashMap<String, String>, String> {
    let c = db.0.lock().map_err(err)?;
    let mut st = c.prepare("SELECT key, value FROM settings").map_err(err)?;
    let rows = st
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .map_err(err)?;
    rows.collect::<Result<HashMap<_, _>, _>>().map_err(err)
}

#[tauri::command]
fn set_setting(db: State<Db>, key: String, value: String) -> Result<(), String> {
    let c = db.0.lock().map_err(err)?;
    c.execute(
        "INSERT INTO settings(key,value) VALUES(?1,?2)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        params![key, value],
    )
    .map_err(err)?;
    Ok(())
}

/// Cached bytes only; empty body = not cached.
#[tauri::command]
fn cache_get(db: State<Db>, url: String) -> Result<Response, String> {
    Ok(Response::new(cache_lookup(&db, &url)?.unwrap_or_default()))
}

/// Returns cached bytes, or downloads the URL (3 retries with back-off on 429/5xx/network errors),
/// stores it in SQLite and returns it. Errors carry the URL, the HTTP status or the underlying cause.
#[tauri::command]
async fn fetch_cached(db: State<'_, Db>, net: State<'_, Net>, url: String) -> Result<Response, String> {
    if let Some(b) = cache_lookup(&db, &url)? {
        return Ok(Response::new(b));
    }
    let mut last = String::new();
    for attempt in 0..4u64 {
        if attempt > 0 {
            tokio::time::sleep(std::time::Duration::from_millis(600 * attempt)).await;
        }
        match net.0.get(&url).send().await {
            Ok(r) => {
                let st = r.status();
                if st.is_success() {
                    match r.bytes().await {
                        Ok(b) => {
                            let v = b.to_vec();
                            store(&db, &url, &v)?;
                            return Ok(Response::new(v));
                        }
                        Err(e) => last = format!("{url}: reading body failed: {}", chain(&e)),
                    }
                } else {
                    last = format!("{url}: HTTP {st}");
                    let retry = st.as_u16() == 429 || st.is_server_error();
                    if st.as_u16() == 429 {
                        if let Some(sec) = r.headers().get("retry-after").and_then(|v| v.to_str().ok()).and_then(|v| v.parse::<u64>().ok()) {
                            tokio::time::sleep(std::time::Duration::from_secs(sec.min(10))).await;
                        }
                    }
                    if !retry { break; }
                }
            }
            Err(e) => last = format!("{url}: {}", chain(&e)),
        }
    }
    Err(last)
}

/// Connection test for the settings page: status + size, or the full error chain.
#[tauri::command]
async fn net_diag(net: State<'_, Net>, url: String) -> Result<String, String> {
    let r = net.0.get(&url).send().await.map_err(|e| chain(&e))?;
    let st = r.status();
    let len = r.content_length().map(|n| format!("{n} bytes")).unwrap_or_else(|| "size unknown".into());
    if st.is_success() { Ok(format!("OK {} · {}", st.as_u16(), len)) } else { Err(format!("HTTP {st}")) }
}

/// Stores a text blob (a user-uploaded translation/tafsir, normalised to JSON) under a key in the same cache table.
#[tauri::command]
fn cache_put(db: State<Db>, url: String, text: String) -> Result<(), String> {
    store(&db, &url, text.as_bytes())
}

#[tauri::command]
fn cache_delete(db: State<Db>, prefix: String) -> Result<usize, String> {
    let c = db.0.lock().map_err(err)?;
    c.execute("DELETE FROM cache WHERE substr(url,1,length(?1))=?1", params![prefix]).map_err(err)
}

/// Toggle a favourite ayah; returns true when it is now a favourite.
#[tauri::command]
fn fav_toggle(db: State<Db>, surah: i64, ayah: i64) -> Result<bool, String> {
    let c = db.0.lock().map_err(err)?;
    let n = c
        .execute("DELETE FROM favourites WHERE surah=?1 AND ayah=?2", params![surah, ayah])
        .map_err(err)?;
    if n == 0 {
        c.execute("INSERT INTO favourites(surah, ayah) VALUES(?1,?2)", params![surah, ayah]).map_err(err)?;
    }
    Ok(n == 0)
}

#[tauri::command]
fn fav_list(db: State<Db>) -> Result<Vec<(i64, i64)>, String> {
    let c = db.0.lock().map_err(err)?;
    let mut st = c.prepare("SELECT surah, ayah FROM favourites ORDER BY created").map_err(err)?;
    let rows = st.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))).map_err(err)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(err)
}

/// Installed font families (fontconfig), preferring those that can show Arabic script - used for the translation/tafsir text.
#[tauri::command]
fn list_fonts() -> Result<Vec<String>, String> {
    use std::process::Command;
    let run = |args: &[&str]| -> Option<Vec<String>> {
        let o = Command::new("fc-list").args(args).output().ok()?;
        if !o.status.success() { return None; }
        let mut v: Vec<String> = String::from_utf8_lossy(&o.stdout)
            .lines()
            .filter_map(|l| l.split(',').next())
            .map(|x| x.trim().to_string())
            .filter(|x| !x.is_empty())
            .collect();
        v.sort_by_key(|x| x.to_lowercase());
        v.dedup();
        Some(v)
    };
    let arabic = run(&[":lang=ar", "family"]).unwrap_or_default();
    if !arabic.is_empty() { return Ok(arabic); }
    run(&[":", "family"]).ok_or_else(|| "fc-list (fontconfig) is not available".to_string())
}

fn main() {
    // Some Linux GPU/driver combinations make WebKitGTK's DMABUF renderer close or blank the window; the classic renderer is fine for this app.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let conn = Connection::open(dir.join("quran.db"))?;
            init(&conn)?;
            let log_path = dir.join("app.log");
            let hook_path = log_path.clone();
            std::panic::set_hook(Box::new(move |info| {
                log_to(&hook_path, &format!("PANIC: {info}"));
                eprintln!("PANIC: {info}");
            }));
            app.manage(LogPath(log_path));
            app.manage(Db(Mutex::new(conn)));
            let client = reqwest::Client::builder()
                .user_agent("Mozilla/5.0 (X11; Linux x86_64) QuranApp/0.1")
                .connect_timeout(std::time::Duration::from_secs(8))
                .timeout(std::time::Duration::from_secs(25))
                .build()?;
            app.manage(Net(client));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            settings_all, set_setting, cache_get, fetch_cached, net_diag, cache_put, cache_delete, list_fonts, log_line, fav_toggle, fav_list
        ])
        .run(tauri::generate_context!())
        .expect("error while running the Quran app");
}
