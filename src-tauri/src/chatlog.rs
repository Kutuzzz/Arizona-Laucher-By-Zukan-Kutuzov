use crate::launcher::open_folder;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatlogFileInfo {
    pub filename: String,
    pub display_date: String,
    pub size_bytes: u64,
    pub modified_ts: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatlogLine {
    pub line_number: usize,
    pub raw: String,
    pub clean: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatlogContent {
    pub filename: String,
    pub total_lines: usize,
    pub matched_lines: usize,
    pub truncated: bool,
    pub lines: Vec<ChatlogLine>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatlogSearchHit {
    pub filename: String,
    pub display_date: String,
    pub line_number: usize,
    pub raw: String,
    pub clean: String,
}

pub fn resolve_chatlog_dir() -> Option<PathBuf> {
    let docs = dirs::document_dir()?;
    let az_dir = docs
        .join("GTA San Andreas User Files")
        .join("SAMP")
        .join("arizona")
        .join("chatlog");
    if az_dir.is_dir() {
        return Some(az_dir);
    }
    let samp_dir = docs.join("GTA San Andreas User Files").join("SAMP");
    if samp_dir.is_dir() {
        return Some(samp_dir);
    }
    None
}

pub fn strip_samp_color_tags(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'{'
            && i + 7 < bytes.len()
            && bytes[i + 7] == b'}'
            && bytes[i + 1..i + 7].iter().all(|b| b.is_ascii_hexdigit())
        {
            i += 8;
            continue;
        }
        if let Some(ch) = input[i..].chars().next() {
            out.push(ch);
            i += ch.len_utf8();
        } else {
            break;
        }
    }
    out
}

pub fn format_filename_date(filename: &str) -> String {
    let stem = filename.trim_end_matches(".txt");
    let parts: Vec<&str> = stem.split(' ').collect();
    if parts.len() == 2 {
        let d: Vec<&str> = parts[0].split('-').collect();
        let t: Vec<&str> = parts[1].split('-').collect();
        if d.len() == 3 && t.len() >= 2 {
            return format!("{}.{}.{} {}:{}", d[2], d[1], d[0], t[0], t[1]);
        }
    }
    stem.to_string()
}

const MAX_CHATLOG_READ_BYTES: u64 = 20 * 1024 * 1024;

fn read_text_file(path: &Path) -> Result<String, String> {
    use std::io::{Read, Seek, SeekFrom};

    let mut file = fs::File::open(path).map_err(|e| format!("Ошибка чтения файла чатлога: {e}"))?;
    let file_len = file
        .metadata()
        .map_err(|e| format!("Ошибка чтения файла чатлога: {e}"))?
        .len();

    let mut bytes = Vec::new();
    if file_len > MAX_CHATLOG_READ_BYTES {
        file.seek(SeekFrom::Start(file_len - MAX_CHATLOG_READ_BYTES))
            .map_err(|e| format!("Ошибка чтения файла чатлога: {e}"))?;
        file.read_to_end(&mut bytes)
            .map_err(|e| format!("Ошибка чтения файла чатлога: {e}"))?;
        // Skip first partial line so UTF-8 and line structure start cleanly
        if let Some(nl_pos) = bytes.iter().position(|&b| b == b'\n') {
            bytes.drain(..=nl_pos);
        }
    } else {
        file.read_to_end(&mut bytes)
            .map_err(|e| format!("Ошибка чтения файла чатлога: {e}"))?;
    }

    match String::from_utf8(bytes) {
        Ok(text) => Ok(text),
        Err(err) => Ok(String::from_utf8_lossy(err.as_bytes()).into_owned()),
    }
}

fn matches_category_filter(clean: &str, filter: &str) -> bool {
    let low = clean.to_lowercase();
    match filter {
        "connections" => {
            low.contains("подключ")
                || low.contains("успешный вход")
                || low.contains("сервер закрыл")
                || low.contains("соединение с сервером потеряно")
                || low.contains("добро пожаловать на arizona")
        }
        "money" => {
            clean.contains('$')
                || low.contains("передал")
                || low.contains("перевел")
                || low.contains("купил")
                || low.contains("продал")
                || low.contains("payday")
                || low.contains("аукцион")
                || low.contains("налог")
        }
        "vip" => {
            low.contains("[vip")
                || low.contains("[vr")
                || low.contains("[premium")
                || low.contains("[объявление")
                || low.contains("[реклама")
                || low.contains("[семья")
        }
        _ => true,
    }
}

fn safe_chatlog_path(dir: &Path, filename: &str) -> Result<PathBuf, String> {
    if filename.is_empty()
        || filename.contains("..")
        || filename.contains('\\')
        || filename.contains('/')
        || filename.contains(':')
        || filename.contains('\0')
        || !filename.to_ascii_lowercase().ends_with(".txt")
    {
        return Err("Недопустимое имя файла чатлога".to_string());
    }
    let path = dir.join(filename);
    if !path.is_file() {
        return Err(format!("Файл чатлога не найден: {filename}"));
    }
    Ok(path)
}

fn collect_txt_files(dir: &Path) -> Vec<(PathBuf, ChatlogFileInfo)> {
    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else {
        return out;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path
            .file_name()
            .and_then(|n| n.to_str())
            .map(ToString::to_string)
        else {
            continue;
        };
        if !name.to_ascii_lowercase().ends_with(".txt") {
            continue;
        }
        let Ok(md) = fs::metadata(&path) else {
            continue;
        };
        if md.len() == 0 {
            continue;
        }
        let modified_ts = md
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let display_date = format_filename_date(&name);
        out.push((
            path,
            ChatlogFileInfo {
                filename: name,
                display_date,
                size_bytes: md.len(),
                modified_ts,
            },
        ));
    }
    out.sort_by_key(|a| std::cmp::Reverse(a.1.modified_ts));
    out
}

#[tauri::command]
pub fn list_chatlog_files() -> Result<Vec<ChatlogFileInfo>, String> {
    let Some(dir) = resolve_chatlog_dir() else {
        return Ok(Vec::new());
    };
    let files = collect_txt_files(&dir)
        .into_iter()
        .take(80)
        .map(|(_, info)| info)
        .collect();
    Ok(files)
}

#[tauri::command]
pub fn read_chatlog_file(
    filename: String,
    query: Option<String>,
    filter: Option<String>,
) -> Result<ChatlogContent, String> {
    let dir =
        resolve_chatlog_dir().ok_or_else(|| "Папка чатлогов Arizona RP не найдена.".to_string())?;
    let path = safe_chatlog_path(&dir, &filename)?;
    let text = read_text_file(&path)?;

    let q_low = query.unwrap_or_default().trim().to_lowercase();
    let filt = filter.unwrap_or_else(|| "all".to_string());

    let mut total_lines = 0usize;
    let mut matched = Vec::new();
    for (idx, line) in text.lines().enumerate() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        total_lines += 1;
        let clean = strip_samp_color_tags(trimmed);
        let clean_trimmed = clean.trim();
        // Skip blank Arizona spacer lines like "[02:44:40]  "
        if clean_trimmed.len() <= 11
            && clean_trimmed.starts_with('[')
            && clean_trimmed.ends_with(']')
        {
            continue;
        }
        if !matches_category_filter(clean_trimmed, &filt) {
            continue;
        }
        if !q_low.is_empty() && !clean_trimmed.to_lowercase().contains(&q_low) {
            continue;
        }
        matched.push(ChatlogLine {
            line_number: idx + 1,
            raw: trimmed.to_string(),
            clean: clean_trimmed.to_string(),
        });
    }

    let matched_lines = matched.len();
    let max_lines = 1200;
    let truncated = matched_lines > max_lines;
    let lines = if truncated {
        matched.split_off(matched_lines - max_lines)
    } else {
        matched
    };

    Ok(ChatlogContent {
        filename,
        total_lines,
        matched_lines,
        truncated,
        lines,
    })
}

#[tauri::command]
pub fn search_all_chatlogs(query: String) -> Result<Vec<ChatlogSearchHit>, String> {
    let q_low = query.trim().to_lowercase();
    if q_low.len() < 2 {
        return Ok(Vec::new());
    }
    let Some(dir) = resolve_chatlog_dir() else {
        return Ok(Vec::new());
    };

    let files = collect_txt_files(&dir);
    let mut hits = Vec::new();

    for (path, info) in files.into_iter().take(60) {
        let Ok(text) = read_text_file(&path) else {
            continue;
        };
        for (idx, line) in text.lines().enumerate() {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            let clean = strip_samp_color_tags(trimmed);
            if clean.to_lowercase().contains(&q_low) {
                hits.push(ChatlogSearchHit {
                    filename: info.filename.clone(),
                    display_date: info.display_date.clone(),
                    line_number: idx + 1,
                    raw: trimmed.to_string(),
                    clean: clean.trim().to_string(),
                });
                if hits.len() >= 300 {
                    return Ok(hits);
                }
            }
        }
    }

    Ok(hits)
}

#[tauri::command]
pub fn open_chatlog_folder() -> Result<(), String> {
    let dir =
        resolve_chatlog_dir().ok_or_else(|| "Папка чатлогов Arizona RP не найдена.".to_string())?;
    open_folder(dir.to_string_lossy().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_samp_hex_color_tags_cleanly() {
        let raw = "[02:44:29] Добро пожаловать на {862626}Arizona Role Play {9999CC}(0.3.7 R3)";
        assert_eq!(
            strip_samp_color_tags(raw),
            "[02:44:29] Добро пожаловать на Arizona Role Play (0.3.7 R3)"
        );
    }

    #[test]
    fn formats_arizona_chatlog_filename_date() {
        assert_eq!(
            format_filename_date("2026-12-14 02-44-29.txt"),
            "14.12.2026 02:44"
        );
    }

    #[test]
    fn rejects_traversal_and_non_txt_chatlog_names() {
        let dir = std::env::temp_dir().join("az_kutuzov_chatlog_test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("mkdir");
        fs::write(dir.join("2026-12-14 02-44-29.txt"), "hello").expect("write txt");
        fs::write(dir.join("evil.exe"), "bin").expect("write exe");

        assert!(safe_chatlog_path(&dir, "2026-12-14 02-44-29.txt").is_ok());
        assert!(safe_chatlog_path(&dir, "../secret.txt").is_err());
        assert!(safe_chatlog_path(&dir, "evil.exe").is_err());
        assert!(safe_chatlog_path(&dir, "C:evil.txt").is_err());
        assert!(safe_chatlog_path(&dir, "sub/log.txt").is_err());

        let _ = fs::remove_dir_all(&dir);
    }
}
