use crate::config::{normalize_game_dir, AppState};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MoonScript {
    pub file_name: String,
    pub display_name: String,
    pub enabled: bool,
    pub compiled: bool,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoonScriptsOverview {
    pub moonloader_found: bool,
    pub moonloader_path: String,
    pub scripts: Vec<MoonScript>,
}

fn moonloader_dir(game_path: &str) -> Option<PathBuf> {
    let norm = normalize_game_dir(game_path);
    if norm.is_empty() {
        return None;
    }
    Some(PathBuf::from(norm).join("moonloader"))
}

fn classify_script_file(file_name: &str) -> Option<(String, bool, bool)> {
    let lower = file_name.to_ascii_lowercase();
    if lower.ends_with(".lua.disabled") {
        let stem = &file_name[..file_name.len() - ".lua.disabled".len()];
        return Some((stem.to_string(), false, false));
    }
    if lower.ends_with(".luac.disabled") {
        let stem = &file_name[..file_name.len() - ".luac.disabled".len()];
        return Some((stem.to_string(), false, true));
    }
    if lower.ends_with(".lua") {
        let stem = &file_name[..file_name.len() - ".lua".len()];
        return Some((stem.to_string(), true, false));
    }
    if lower.ends_with(".luac") {
        let stem = &file_name[..file_name.len() - ".luac".len()];
        return Some((stem.to_string(), true, true));
    }
    None
}

pub fn scan_moonloader_dir(dir: &Path) -> Vec<MoonScript> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut scripts = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let file_name = entry.file_name().to_string_lossy().to_string();
        let Some((display_name, enabled, compiled)) = classify_script_file(&file_name) else {
            continue;
        };
        let size_bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);
        scripts.push(MoonScript {
            file_name,
            display_name,
            enabled,
            compiled,
            size_bytes,
        });
    }
    scripts.sort_by(|a, b| {
        b.enabled.cmp(&a.enabled).then_with(|| {
            a.display_name
                .to_lowercase()
                .cmp(&b.display_name.to_lowercase())
        })
    });
    scripts
}

pub fn toggle_script_in_dir(
    dir: &Path,
    file_name: &str,
    enable: bool,
) -> Result<Vec<MoonScript>, String> {
    if file_name.is_empty()
        || file_name.contains('/')
        || file_name.contains('\\')
        || file_name.contains("..")
    {
        return Err("Некорректное имя файла скрипта".to_string());
    }
    let Some((_, currently_enabled, _)) = classify_script_file(file_name) else {
        return Err("Файл не является скриптом MoonLoader (.lua / .luac)".to_string());
    };
    if currently_enabled == enable {
        return Ok(scan_moonloader_dir(dir));
    }

    let src = dir.join(file_name);
    if !src.is_file() {
        return Err(format!("Скрипт не найден: {file_name}"));
    }

    let target_name = if enable {
        file_name
            .strip_suffix(".disabled")
            .or_else(|| file_name.strip_suffix(".DISABLED"))
            .ok_or_else(|| "Невозможно включить этот файл".to_string())?
            .to_string()
    } else {
        format!("{file_name}.disabled")
    };

    let dst = dir.join(&target_name);
    if dst.exists() {
        return Err(format!("Файл {target_name} уже существует"));
    }

    fs::rename(&src, &dst).map_err(|e| format!("Не удалось переключить скрипт: {e}"))?;
    Ok(scan_moonloader_dir(dir))
}

#[tauri::command]
pub fn list_moonloader_scripts(
    state: tauri::State<'_, AppState>,
    game_path_override: Option<String>,
) -> Result<MoonScriptsOverview, String> {
    let game_path = match game_path_override {
        Some(p) if !p.trim().is_empty() => p,
        _ => state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?
            .game_path
            .clone(),
    };

    let Some(dir) = moonloader_dir(&game_path) else {
        return Ok(MoonScriptsOverview {
            moonloader_found: false,
            moonloader_path: String::new(),
            scripts: Vec::new(),
        });
    };

    let found = dir.is_dir();
    let scripts = if found {
        scan_moonloader_dir(&dir)
    } else {
        Vec::new()
    };

    Ok(MoonScriptsOverview {
        moonloader_found: found,
        moonloader_path: dir.to_string_lossy().to_string(),
        scripts,
    })
}

#[tauri::command]
pub fn toggle_moonloader_script(
    state: tauri::State<'_, AppState>,
    file_name: String,
    enable: bool,
) -> Result<MoonScriptsOverview, String> {
    let game_path = state
        .config
        .lock()
        .map_err(|_| "Ошибка блокировки конфига".to_string())?
        .game_path
        .clone();

    let dir = moonloader_dir(&game_path)
        .filter(|d| d.is_dir())
        .ok_or_else(|| "Папка moonloader не найдена в директории игры".to_string())?;

    let scripts = toggle_script_in_dir(&dir, &file_name, enable)?;
    Ok(MoonScriptsOverview {
        moonloader_found: true,
        moonloader_path: dir.to_string_lossy().to_string(),
        scripts,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scans_and_toggles_scripts_safely() {
        let dir = std::env::temp_dir().join(format!("az-kutuzov-mods-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("AutoReboot.lua"), b"-- lua").unwrap();
        fs::write(dir.join("helper.luac"), b"compiled").unwrap();
        fs::write(dir.join("readme.txt"), b"ignore").unwrap();

        let initial = scan_moonloader_dir(&dir);
        assert_eq!(initial.len(), 2);
        assert!(initial.iter().all(|s| s.enabled));

        let after_disable = toggle_script_in_dir(&dir, "AutoReboot.lua", false).unwrap();
        let auto = after_disable
            .iter()
            .find(|s| s.display_name == "AutoReboot")
            .unwrap();
        assert!(!auto.enabled);
        assert_eq!(auto.file_name, "AutoReboot.lua.disabled");

        let after_enable = toggle_script_in_dir(&dir, "AutoReboot.lua.disabled", true).unwrap();
        let auto2 = after_enable
            .iter()
            .find(|s| s.display_name == "AutoReboot")
            .unwrap();
        assert!(auto2.enabled);

        assert!(toggle_script_in_dir(&dir, "../evil.lua", false).is_err());

        let _ = fs::remove_dir_all(&dir);
    }
}
