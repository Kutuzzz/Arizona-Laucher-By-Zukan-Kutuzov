use crate::config::{
    normalize_game_dir, read_official_installed_mod_ids, save_config_atomic, AppState,
    InstalledModRecord,
};
use md5::{Digest, Md5};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;
use tauri::Emitter;

const MODS_API_BASES: [&str; 2] = [
    "https://api-samp.arizona-five.com/launcher/mods",
    "https://arz-api-reserve.s-amp.com/launcher/mods",
];
const MAX_MOD_FILE_BYTES: u64 = 64 * 1024 * 1024;
const MAX_MOD_TOTAL_BYTES: u64 = 512 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ArizonaModItem {
    pub id: i64,
    pub title: String,
    pub author: String,
    pub version: String,
    pub short_description: String,
    pub description: String,
    pub category: String,
    pub image_url: String,
    pub month_downloads: u64,
    pub total_downloads: u64,
    pub dependency_mods_ids: Vec<i64>,
    pub is_top_of_month: bool,
    pub installed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModInstallProgress {
    pub mod_id: i64,
    pub stage: String,
    pub files_done: usize,
    pub files_total: usize,
    pub bytes_done: u64,
    pub bytes_total: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModActionResult {
    pub success: bool,
    pub message: String,
    pub files_count: usize,
}

#[derive(Debug, Clone)]
pub struct ModFileEntry {
    pub rel_path: String,
    pub hash: String,
    pub size: u64,
}

static MOD_TREE_CACHE: Mutex<Option<HashMap<String, Vec<ModFileEntry>>>> = Mutex::new(None);

fn normalize_image_url(raw: &str) -> String {
    let trimmed = raw.trim();
    if let Some(rest) = trimmed.strip_prefix("http://") {
        format!("https://{rest}")
    } else {
        trimmed.to_string()
    }
}

fn json_version_to_string(val: Option<&serde_json::Value>) -> String {
    match val {
        Some(serde_json::Value::String(s)) => s.trim().to_string(),
        Some(serde_json::Value::Number(n)) => n.to_string(),
        _ => String::new(),
    }
}

pub fn parse_arizona_mods_payload(
    raw: &str,
    installed_ids: &HashSet<i64>,
) -> Result<Vec<ArizonaModItem>, String> {
    let root: serde_json::Value =
        serde_json::from_str(raw).map_err(|e| format!("Некорректный JSON каталога модов: {e}"))?;

    let mut seen = HashSet::new();
    let mut result = Vec::new();

    let buckets = [
        (root.get("topOfMonth").and_then(|v| v.as_array()), true),
        (root.get("mods").and_then(|v| v.as_array()), false),
    ];

    for (maybe_arr, is_top) in buckets {
        let Some(arr) = maybe_arr else {
            continue;
        };
        for item in arr {
            let Some(id) = item.get("id").and_then(|v| v.as_i64()) else {
                continue;
            };
            if !seen.insert(id) {
                continue;
            }
            let title = item
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if title.is_empty() {
                continue;
            }
            let author = item
                .get("author")
                .and_then(|v| v.as_str())
                .unwrap_or("Arizona")
                .trim()
                .to_string();
            let version = json_version_to_string(item.get("version"));
            let short_description = item
                .get("shortDescription")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let description = item
                .get("description")
                .and_then(|v| v.as_str())
                .unwrap_or(&short_description)
                .trim()
                .to_string();
            let category = item
                .get("category")
                .and_then(|v| v.as_str())
                .unwrap_or("other")
                .trim()
                .to_ascii_lowercase();
            let image_url = item
                .get("image")
                .and_then(|v| v.as_str())
                .map(normalize_image_url)
                .unwrap_or_default();
            let month_downloads = item
                .get("monthDownloads")
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            let total_downloads = item
                .get("totalDownloads")
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            let dependency_mods_ids = item
                .get("dependencyModsIds")
                .and_then(|v| v.as_array())
                .map(|arr| arr.iter().filter_map(|x| x.as_i64()).collect())
                .unwrap_or_default();

            result.push(ArizonaModItem {
                id,
                title,
                author,
                version,
                short_description,
                description,
                category,
                image_url,
                month_downloads,
                total_downloads,
                dependency_mods_ids,
                is_top_of_month: is_top,
                installed: installed_ids.contains(&id),
            });
        }
    }

    Ok(result)
}

pub fn flatten_mod_tree(nodes: &[serde_json::Value], prefix: &str, out: &mut Vec<ModFileEntry>) {
    for node in nodes {
        let Some(name) = node.get("name").and_then(|v| v.as_str()) else {
            continue;
        };
        let rel = if prefix.is_empty() {
            name.to_string()
        } else {
            format!("{prefix}/{name}")
        };
        match node.get("type").and_then(|v| v.as_str()) {
            Some("dir") => {
                if let Some(children) = node.get("data").and_then(|v| v.as_array()) {
                    flatten_mod_tree(children, &rel, out);
                }
            }
            _ => {
                out.push(ModFileEntry {
                    rel_path: rel,
                    hash: node
                        .get("hash")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .trim()
                        .to_ascii_lowercase(),
                    size: node.get("size").and_then(|v| v.as_u64()).unwrap_or(0),
                });
            }
        }
    }
}

pub fn validate_mod_rel_path(rel: &str) -> Result<(), String> {
    if rel.is_empty() || rel.contains('\0') {
        return Err(format!("Некорректный путь файла мода: {rel}"));
    }
    let p = Path::new(rel);
    if p.is_absolute() || rel.starts_with('/') || rel.starts_with('\\') {
        return Err(format!("Абсолютный путь файла мода запрещён: {rel}"));
    }
    for comp in p.components() {
        match comp {
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(format!("Небезопасный путь файла мода: {rel}"));
            }
            _ => {}
        }
    }
    if rel.split(['/', '\\']).any(|seg| seg.contains(':')) {
        return Err(format!("Недопустимый сегмент пути мода: {rel}"));
    }
    let lower = rel.to_ascii_lowercase();
    const BLOCKED_EXTS: &[&str] = &[
        ".exe", ".bat", ".cmd", ".ps1", ".vbs", ".scr", ".msi", ".com", ".pif", ".hta",
    ];
    if BLOCKED_EXTS.iter().any(|ext| lower.ends_with(ext)) {
        return Err(format!(
            "Загрузка исполняемых файлов через моды запрещена: {rel}"
        ));
    }
    Ok(())
}

pub fn encode_rel_url(rel: &str) -> String {
    rel.split('/')
        .map(|seg| seg.replace('%', "%25").replace(' ', "%20"))
        .collect::<Vec<_>>()
        .join("/")
}

fn build_http_client(timeout_secs: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(timeout_secs))
        .user_agent("Mozilla/5.0 ArizonaLauncherByKutuzov/1.0")
        .build()
        .map_err(|e| format!("Ошибка HTTP-клиента: {e}"))
}

async fn fetch_mod_tree(mod_id: i64, version: &str) -> Result<Vec<ModFileEntry>, String> {
    let cache_key = format!("{mod_id}:{version}");
    if let Ok(guard) = MOD_TREE_CACHE.lock() {
        if let Some(list) = guard.as_ref().and_then(|map| map.get(&cache_key)) {
            return Ok(list.clone());
        }
    }

    let client = build_http_client(20)?;
    let mut last_err = "Каталог модов не ответил".to_string();

    for base in MODS_API_BASES {
        let url = format!("{base}/arizona/{mod_id}");
        let resp = match client.get(&url).send().await {
            Ok(r) if r.status().is_success() => r,
            Ok(r) => {
                last_err = format!("Мод {mod_id} недоступен (HTTP {})", r.status());
                continue;
            }
            Err(e) => {
                last_err = format!("Ошибка сети при получении файлов мода: {e}");
                continue;
            }
        };
        let body = resp
            .text()
            .await
            .map_err(|e| format!("Ошибка чтения дерева мода: {e}"))?;
        let json: serde_json::Value =
            serde_json::from_str(&body).map_err(|e| format!("Битый JSON дерева мода: {e}"))?;
        let data = json
            .get("data")
            .and_then(|v| v.as_array())
            .ok_or_else(|| "В ответе сервера нет списка файлов мода".to_string())?;

        let mut files = Vec::new();
        flatten_mod_tree(data, "", &mut files);
        for f in &files {
            validate_mod_rel_path(&f.rel_path)?;
        }

        if let Ok(mut guard) = MOD_TREE_CACHE.lock() {
            let map = guard.get_or_insert_with(HashMap::new);
            map.insert(cache_key, files.clone());
        }
        return Ok(files);
    }

    Err(last_err)
}

async fn download_mod_file(
    client: &reqwest::Client,
    mod_id: i64,
    rel_path: &str,
    expected_md5: &str,
) -> Result<Vec<u8>, String> {
    let encoded = encode_rel_url(rel_path);
    let urls = [
        format!("https://pc.az-ins.com/resource/mods/{mod_id}/{encoded}"),
        format!("https://arz-pc.react-group.tech/resource/mods/{mod_id}/{encoded}"),
    ];

    let mut last_err = "Зеркала CDN не ответили".to_string();
    for url in urls {
        let resp = match client.get(&url).send().await {
            Ok(r) if r.status().is_success() => r,
            Ok(r) => {
                last_err = format!("HTTP {}", r.status());
                continue;
            }
            Err(e) => {
                last_err = e.to_string();
                continue;
            }
        };
        let bytes = match resp.bytes().await {
            Ok(b) => b,
            Err(e) => {
                last_err = e.to_string();
                continue;
            }
        };
        if bytes.len() as u64 > MAX_MOD_FILE_BYTES {
            last_err = format!("Файл {rel_path} превышает допустимый размер");
            continue;
        }
        if !expected_md5.is_empty() {
            let mut hasher = Md5::new();
            hasher.update(&bytes);
            let actual = format!("{:x}", hasher.finalize());
            if actual != expected_md5 {
                last_err = format!("Контрольная сумма MD5 не совпала ({actual} != {expected_md5})");
                continue;
            }
        }
        return Ok(bytes.to_vec());
    }
    Err(last_err)
}

#[tauri::command]
pub async fn fetch_arizona_mods(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<ArizonaModItem>, String> {
    let mut installed_ids: HashSet<i64> = {
        let guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        guard
            .installed_mods
            .keys()
            .filter_map(|k| k.parse::<i64>().ok())
            .collect()
    };
    for official_id in read_official_installed_mod_ids() {
        installed_ids.insert(official_id);
    }

    let client = build_http_client(15)?;
    let mut last_err = "Нет связи с каталогом модов Arizona RP".to_string();

    for base in MODS_API_BASES {
        let url = format!("{base}/arizona");
        let resp = match client.get(&url).send().await {
            Ok(r) if r.status().is_success() => r,
            Ok(r) => {
                last_err = format!("Каталог модов вернул HTTP {}", r.status());
                continue;
            }
            Err(e) => {
                last_err = format!("Ошибка сети: {e}");
                continue;
            }
        };
        let body = resp
            .text()
            .await
            .map_err(|e| format!("Ошибка чтения каталога модов: {e}"))?;
        return parse_arizona_mods_payload(&body, &installed_ids);
    }

    Err(last_err)
}

#[tauri::command]
pub async fn install_arizona_mod(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    mod_id: i64,
    version: String,
    title: String,
) -> Result<ModActionResult, String> {
    let (game_path, prev_added): (String, HashSet<String>) = {
        let guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        let existing_added = guard
            .installed_mods
            .get(&mod_id.to_string())
            .map(|rec| rec.files.iter().cloned().collect())
            .unwrap_or_default();
        (normalize_game_dir(&guard.game_path), existing_added)
    };
    let game_dir = PathBuf::from(&game_path);
    if game_path.is_empty() || !game_dir.join("gta_sa.exe").is_file() {
        return Ok(ModActionResult {
            success: false,
            message: "Сначала укажите папку с установленной Arizona RP (где находится gta_sa.exe)"
                .to_string(),
            files_count: 0,
        });
    }

    let files = fetch_mod_tree(mod_id, &version).await?;
    if files.is_empty() {
        return Ok(ModActionResult {
            success: false,
            message: "В этом моде нет файлов для установки".to_string(),
            files_count: 0,
        });
    }

    let bytes_total: u64 = files.iter().map(|f| f.size).sum();
    if bytes_total > MAX_MOD_TOTAL_BYTES {
        return Err("Размер мода превышает допустимый лимит".to_string());
    }
    for f in &files {
        validate_mod_rel_path(&f.rel_path)?;
        if f.size > MAX_MOD_FILE_BYTES {
            return Err(format!("Файл {} слишком большой", f.rel_path));
        }
    }

    let client = build_http_client(90)?;
    let total_n = files.len();
    let mut bytes_done: u64 = 0;
    let mut added = Vec::new();
    let mut replaced = Vec::new();

    for (idx, file) in files.iter().enumerate() {
        let _ = app.emit(
            "arizona-mod-progress",
            ModInstallProgress {
                mod_id,
                stage: "downloading".to_string(),
                files_done: idx,
                files_total: total_n,
                bytes_done,
                bytes_total,
            },
        );

        let body = download_mod_file(&client, mod_id, &file.rel_path, &file.hash)
            .await
            .map_err(|e| format!("Не удалось скачать {}: {e}", file.rel_path))?;

        let dest = game_dir.join(&file.rel_path);
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Не удалось создать папку {}: {e}", parent.display()))?;
        }
        let existed = dest.exists();
        fs::write(&dest, &body)
            .map_err(|e| format!("Не удалось записать {}: {e}", dest.display()))?;

        if existed && !prev_added.contains(&file.rel_path) {
            replaced.push(file.rel_path.clone());
        } else {
            added.push(file.rel_path.clone());
        }
        bytes_done += file.size;
    }

    let _ = app.emit(
        "arizona-mod-progress",
        ModInstallProgress {
            mod_id,
            stage: "done".to_string(),
            files_done: total_n,
            files_total: total_n,
            bytes_done,
            bytes_total,
        },
    );

    {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        guard.installed_mods.insert(
            mod_id.to_string(),
            InstalledModRecord {
                version,
                title: title.clone(),
                files: added,
                replaced,
            },
        );
        save_config_atomic(&state.config_path, &guard)?;
    }

    Ok(ModActionResult {
        success: true,
        message: format!("Мод «{title}» установлен ({total_n} файлов)"),
        files_count: total_n,
    })
}

#[tauri::command]
pub async fn uninstall_arizona_mod(
    state: tauri::State<'_, AppState>,
    mod_id: i64,
    version: String,
    title: String,
) -> Result<ModActionResult, String> {
    let (game_path, record) = {
        let guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        (
            normalize_game_dir(&guard.game_path),
            guard.installed_mods.get(&mod_id.to_string()).cloned(),
        )
    };
    let game_dir = PathBuf::from(&game_path);
    if game_path.is_empty() || !game_dir.is_dir() {
        return Ok(ModActionResult {
            success: false,
            message: "Папка с игрой не найдена".to_string(),
            files_count: 0,
        });
    }

    let files_to_remove: Vec<String> = match record {
        Some(rec) => rec.files,
        None => fetch_mod_tree(mod_id, &version)
            .await?
            .into_iter()
            .map(|f| f.rel_path)
            .collect(),
    };

    let mut removed = 0usize;
    for rel in &files_to_remove {
        validate_mod_rel_path(rel)?;
        let dest = game_dir.join(rel);
        if dest.is_file() && fs::remove_file(&dest).is_ok() {
            removed += 1;
        }
    }

    {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        guard.installed_mods.remove(&mod_id.to_string());
        save_config_atomic(&state.config_path, &guard)?;
    }

    Ok(ModActionResult {
        success: true,
        message: format!("Мод «{title}» удалён (удалено файлов: {removed})"),
        files_count: removed,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_and_deduplicates_arizona_mods_catalog() {
        let json = r#"{
            "topOfMonth": [
                {"id": 1, "title": "Moonloader", "author": "FYP", "version": "26.7.1", "shortDescription": "Lua", "category": "script", "image": "http://pc.az-ins.com/resource/mods/1/image.png", "monthDownloads": 100, "totalDownloads": 5000}
            ],
            "mods": [
                {"id": 1, "title": "Moonloader", "author": "FYP", "version": "26.7.1", "shortDescription": "Lua", "category": "script", "image": "http://pc.az-ins.com/resource/mods/1/image.png"},
                {"id": 72, "title": "Anti-AFK", "author": "Arizona", "version": 1, "shortDescription": "No AFK", "category": "script", "image": "http://pc.az-ins.com/resource/mods/72/image.png"}
            ]
        }"#;
        let mut installed = HashSet::new();
        installed.insert(1);

        let items = parse_arizona_mods_payload(json, &installed).expect("parse ok");
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].id, 1);
        assert!(items[0].is_top_of_month);
        assert!(items[0].installed);
        assert_eq!(
            items[0].image_url,
            "https://pc.az-ins.com/resource/mods/1/image.png"
        );
        assert_eq!(items[1].version, "1");
        assert!(!items[1].installed);
    }

    #[test]
    fn validates_mod_paths_and_flattens_tree() {
        assert!(validate_mod_rel_path("moonloader/sample.lua").is_ok());
        assert!(validate_mod_rel_path("../evil.lua").is_err());
        assert!(validate_mod_rel_path("C:/Windows/win.ini").is_err());
        assert!(validate_mod_rel_path("bin/malware.exe").is_err());
        assert!(validate_mod_rel_path("scripts/run.bat").is_err());
        assert!(validate_mod_rel_path("scripts/run.ps1").is_err());
        assert!(validate_mod_rel_path("scripts/run.vbs").is_err());
        assert!(validate_mod_rel_path("setup.msi").is_err());

        let tree = serde_json::json!([
            {
                "name": "moonloader",
                "type": "dir",
                "data": [
                    { "name": "test.lua", "type": "file", "hash": "abc", "size": 128 }
                ]
            }
        ]);
        let mut out = Vec::new();
        flatten_mod_tree(tree.as_array().unwrap(), "", &mut out);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].rel_path, "moonloader/test.lua");
        assert_eq!(out[0].size, 128);
    }
}
