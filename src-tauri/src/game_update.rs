use crate::config::AppState;
use crate::launcher::is_gta_running;
use md5::{Digest, Md5};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

pub const DEFAULT_CDN_MAIN: &str = "https://pc.az-ins.com/release";
pub const DEFAULT_CDN_RESERVE: &str = "https://arz-pc.react-group.tech/release";
const USER_AGENT: &str = "ArizonaLauncher/2.0";

#[derive(Debug, Deserialize)]
pub struct ManifestRoot {
    pub data: Vec<ManifestNode>,
}

#[derive(Debug, Deserialize)]
pub struct ManifestNode {
    #[serde(rename = "type")]
    pub kind: Option<String>,
    pub name: Option<String>,
    pub install_as: Option<String>,
    pub size: Option<u64>,
    pub hash: Option<String>,
    pub date_change: Option<i64>,
    pub variant_tag: Option<String>,
    pub data: Option<Vec<ManifestNode>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EntryKind {
    Dir,
    File,
    Check,
    Delete,
}

#[derive(Debug, Clone)]
pub struct ManifestEntry {
    pub rel: String,
    pub source_rel: String,
    pub kind: EntryKind,
    pub size: u64,
    pub hash: String,
    pub date: i64,
    pub res: bool,
}

#[derive(Debug, Default)]
pub struct FlatManifest {
    pub entries: Vec<ManifestEntry>,
    pub files: usize,
    pub bytes: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PlanAction {
    Mkdir,
    Delete,
    DateFix,
    Download,
}

#[derive(Debug, Clone)]
pub struct PlanItem {
    pub entry: ManifestEntry,
    pub action: PlanAction,
}

#[derive(Debug, Default, Clone)]
pub struct UpdatePlan {
    pub items: Vec<PlanItem>,
    pub download_count: usize,
    pub download_bytes: u64,
    pub delete_count: usize,
    pub date_fix_count: usize,
    pub mkdir_count: usize,
    pub ok_count: usize,
    pub total_manifest_files: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameUpdateCheckResult {
    pub up_to_date: bool,
    pub total_manifest_files: usize,
    pub ok_files: usize,
    pub files_to_download: usize,
    pub download_bytes: u64,
    pub files_to_delete: usize,
    pub date_fix_count: usize,
    pub cdn_used: String,
    pub sample_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameUpdateInstallResult {
    pub success: bool,
    pub message: String,
    pub downloaded_files: usize,
    pub downloaded_bytes: u64,
    pub deleted_files: usize,
    pub fixed_dates: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameUpdateProgress {
    pub stage: String,
    pub files_done: usize,
    pub files_total: usize,
    pub bytes_done: u64,
    pub bytes_total: u64,
    pub current_file: String,
    pub speed_bps: u64,
}

pub fn flatten_manifest(root: &ManifestRoot, future_variant: bool) -> FlatManifest {
    let want = if future_variant { "future" } else { "default" };
    let mut out = FlatManifest::default();
    walk_nodes(&root.data, "", "", want, false, &mut out);
    for e in &out.entries {
        if e.res || e.kind == EntryKind::Dir {
            continue;
        }
        out.files += 1;
        out.bytes += e.size;
    }
    out
}

fn join_rel(prefix: &str, name: &str) -> String {
    if prefix.is_empty() {
        name.to_string()
    } else {
        format!("{prefix}/{name}")
    }
}

fn walk_nodes(
    nodes: &[ManifestNode],
    prefix: &str,
    source_prefix: &str,
    want: &str,
    in_res: bool,
    out: &mut FlatManifest,
) {
    for node in nodes {
        if let Some(tag) = &node.variant_tag {
            if tag != want {
                continue;
            }
        }
        let is_res = in_res || node.kind.as_deref() == Some("res");
        let name = node.install_as.clone().or_else(|| node.name.clone());
        let rel = match &name {
            Some(nm) => join_rel(prefix, nm),
            None => prefix.to_string(),
        };
        let source_name = node.name.as_deref().or(node.install_as.as_deref());
        let source_rel = source_name
            .map(|nm| join_rel(source_prefix, nm))
            .unwrap_or_else(|| source_prefix.to_string());

        match node.kind.as_deref() {
            None => {
                if let Some(children) = &node.data {
                    walk_nodes(children, prefix, source_prefix, want, is_res, out);
                }
            }
            Some("dir") => {
                out.entries.push(ManifestEntry {
                    rel: rel.clone(),
                    source_rel: source_rel.clone(),
                    kind: EntryKind::Dir,
                    size: 0,
                    hash: String::new(),
                    date: 0,
                    res: is_res,
                });
                if let Some(children) = &node.data {
                    walk_nodes(children, &rel, &source_rel, want, is_res, out);
                }
            }
            Some("delete") => out.entries.push(ManifestEntry {
                rel,
                source_rel,
                kind: EntryKind::Delete,
                size: 0,
                hash: String::new(),
                date: node.date_change.unwrap_or(0),
                res: is_res,
            }),
            Some(kind_str) => {
                let kind = if kind_str == "check" {
                    EntryKind::Check
                } else {
                    EntryKind::File
                };
                out.entries.push(ManifestEntry {
                    rel: rel.clone(),
                    source_rel: source_rel.clone(),
                    kind,
                    size: node.size.unwrap_or(0),
                    hash: node.hash.clone().unwrap_or_default(),
                    date: node.date_change.unwrap_or(0),
                    res: is_res,
                });
                if let Some(children) = &node.data {
                    walk_nodes(children, &rel, &source_rel, want, is_res, out);
                }
            }
        }
    }
}

pub fn confined_join(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let norm = rel.replace('\\', "/");
    if norm.is_empty() || norm.starts_with('/') {
        return Err(format!("Недопустимый путь в манифесте: {rel}"));
    }
    for seg in norm.split('/') {
        if seg.is_empty() || seg == "." || seg == ".." || seg.contains(':') {
            return Err(format!("Небезопасный путь в манифесте: {rel}"));
        }
    }
    let joined = root.join(&norm);
    if !joined.starts_with(root) {
        return Err(format!("Путь выходит за пределы папки игры: {rel}"));
    }
    Ok(joined)
}

fn encode_rel(rel: &str) -> String {
    let mut out = String::with_capacity(rel.len() + 8);
    for b in rel.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' | b'/' => {
                out.push(b as char);
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

fn file_url(cdn: &str, source_rel: &str) -> String {
    format!(
        "{}/game/{}",
        cdn.trim_end_matches('/'),
        encode_rel(source_rel)
    )
}

fn mtime_secs(md: &fs::Metadata) -> i64 {
    md.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn set_mtime(path: &Path, unix_secs: i64) {
    if unix_secs <= 0 {
        return;
    }
    let target_time = UNIX_EPOCH + Duration::from_secs(unix_secs as u64);
    if let Ok(file) = fs::OpenOptions::new().write(true).open(path) {
        let _ = file.set_modified(target_time);
    }
}

fn md5_file_cancelable(path: &Path, cancel: &AtomicBool) -> Result<String, String> {
    if cancel.load(Ordering::Relaxed) {
        return Err("Отменено пользователем".to_string());
    }
    let mut file =
        File::open(path).map_err(|e| format!("Ошибка чтения {}: {e}", path.display()))?;
    let mut hasher = Md5::new();
    let mut buf = vec![0u8; 512 * 1024];
    let mut since_check: u64 = 0;

    loop {
        let n = file
            .read(&mut buf)
            .map_err(|e| format!("Ошибка чтения {}: {e}", path.display()))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        since_check += n as u64;
        if since_check >= 8 * 1024 * 1024 {
            if cancel.load(Ordering::Relaxed) {
                return Err("Отменено пользователем".to_string());
            }
            since_check = 0;
        }
    }

    Ok(format!("{:x}", hasher.finalize()))
}

pub fn build_local_plan<F>(
    flat: &FlatManifest,
    target_dir: &Path,
    cancel: &AtomicBool,
    on_progress: Option<&F>,
) -> Result<UpdatePlan, String>
where
    F: Fn(usize, usize, u64, u64, &str) + Send + Sync,
{
    let mut plan = UpdatePlan {
        total_manifest_files: flat.files,
        ..Default::default()
    };

    struct PendingHash {
        path: PathBuf,
        expect: String,
        size: u64,
        mtime: i64,
        entry: ManifestEntry,
    }

    let mut pending: Vec<Option<PendingHash>> = Vec::new();
    let mut checked_files: usize = 0;
    let mut scanned_bytes: u64 = 0;
    let mut last_emit = Instant::now();

    for entry in &flat.entries {
        if cancel.load(Ordering::Relaxed) {
            return Err("Проверка отменена пользователем".to_string());
        }
        if entry.res {
            continue;
        }
        let Ok(path) = confined_join(target_dir, &entry.rel) else {
            continue;
        };

        match entry.kind {
            EntryKind::Dir => {
                if path.is_dir() {
                    plan.ok_count += 1;
                } else {
                    plan.mkdir_count += 1;
                    plan.items.push(PlanItem {
                        entry: entry.clone(),
                        action: PlanAction::Mkdir,
                    });
                }
            }
            EntryKind::Delete => {
                checked_files += 1;
                if let Ok(md) = fs::metadata(&path) {
                    if md.is_file() && mtime_secs(&md) < entry.date {
                        plan.delete_count += 1;
                        plan.items.push(PlanItem {
                            entry: entry.clone(),
                            action: PlanAction::Delete,
                        });
                    }
                }
            }
            EntryKind::File | EntryKind::Check => {
                checked_files += 1;
                if let Some(cb) = on_progress {
                    if last_emit.elapsed() >= Duration::from_millis(120) {
                        cb(
                            checked_files,
                            flat.files,
                            scanned_bytes,
                            flat.bytes,
                            &entry.rel,
                        );
                        last_emit = Instant::now();
                    }
                }

                let md = match fs::metadata(&path) {
                    Ok(m) if m.is_file() => m,
                    _ => {
                        plan.download_count += 1;
                        plan.download_bytes += entry.size;
                        plan.items.push(PlanItem {
                            entry: entry.clone(),
                            action: PlanAction::Download,
                        });
                        scanned_bytes += entry.size;
                        continue;
                    }
                };

                if md.len() != entry.size {
                    plan.download_count += 1;
                    plan.download_bytes += entry.size;
                    plan.items.push(PlanItem {
                        entry: entry.clone(),
                        action: PlanAction::Download,
                    });
                    scanned_bytes += entry.size;
                    continue;
                }

                let mtime = mtime_secs(&md);
                let need_hash = (entry.kind == EntryKind::Check && mtime != entry.date)
                    || (entry.kind == EntryKind::File && entry.date > mtime);

                if need_hash && !entry.hash.is_empty() {
                    pending.push(Some(PendingHash {
                        path,
                        expect: entry.hash.to_lowercase(),
                        size: entry.size,
                        mtime,
                        entry: entry.clone(),
                    }));
                } else if entry.kind == EntryKind::File && mtime > entry.date && entry.date > 0 {
                    plan.date_fix_count += 1;
                    plan.ok_count += 1;
                    plan.items.push(PlanItem {
                        entry: entry.clone(),
                        action: PlanAction::DateFix,
                    });
                    scanned_bytes += entry.size;
                } else {
                    plan.ok_count += 1;
                    scanned_bytes += entry.size;
                }
            }
        }
    }

    if !pending.is_empty() {
        let workers = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(2)
            .min(4)
            .min(pending.len());
        let next_idx = AtomicUsize::new(0);
        let hashed_bytes = AtomicU64::new(0);
        let results = std::sync::Mutex::new(vec![false; pending.len()]);

        std::thread::scope(|scope| {
            for _ in 0..workers {
                scope.spawn(|| loop {
                    if cancel.load(Ordering::Relaxed) {
                        break;
                    }
                    let idx = next_idx.fetch_add(1, Ordering::Relaxed);
                    if idx >= pending.len() {
                        break;
                    }
                    let Some(item) = pending[idx].as_ref() else {
                        continue;
                    };
                    let ok = match md5_file_cancelable(&item.path, cancel) {
                        Ok(actual) => actual.eq_ignore_ascii_case(&item.expect),
                        Err(_) => {
                            if cancel.load(Ordering::Relaxed) {
                                break;
                            }
                            false
                        }
                    };
                    if let Ok(mut guard) = results.lock() {
                        guard[idx] = ok;
                    }
                    let done = hashed_bytes.fetch_add(item.size, Ordering::Relaxed) + item.size;
                    if let Some(cb) = on_progress {
                        cb(
                            checked_files,
                            flat.files,
                            scanned_bytes + done,
                            flat.bytes,
                            &item.entry.rel,
                        );
                    }
                });
            }
        });

        if cancel.load(Ordering::Relaxed) {
            return Err("Проверка отменена пользователем".to_string());
        }

        let flags = results
            .into_inner()
            .unwrap_or_else(|_| vec![false; pending.len()]);

        for (idx, maybe_item) in pending.into_iter().enumerate() {
            let Some(item) = maybe_item else {
                continue;
            };
            if !flags[idx] {
                plan.download_count += 1;
                plan.download_bytes += item.entry.size;
                plan.items.push(PlanItem {
                    entry: item.entry,
                    action: PlanAction::Download,
                });
            } else {
                plan.ok_count += 1;
                if item.mtime != item.entry.date && item.entry.date > 0 {
                    plan.date_fix_count += 1;
                    plan.items.push(PlanItem {
                        entry: item.entry,
                        action: PlanAction::DateFix,
                    });
                }
            }
        }
    }

    Ok(plan)
}

fn build_http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .no_proxy()
        .connect_timeout(Duration::from_secs(15))
        .user_agent(USER_AGENT)
        .build()
        .map_err(|e| format!("Ошибка HTTP-клиента: {e}"))
}

async fn fetch_manifest_with_fallback(
    client: &reqwest::Client,
    cancel: &AtomicBool,
) -> Result<(ManifestRoot, String), String> {
    let mut last_err = String::new();
    for cdn in [DEFAULT_CDN_MAIN, DEFAULT_CDN_RESERVE] {
        if cancel.load(Ordering::Relaxed) {
            return Err("Отменено пользователем".to_string());
        }
        let url = format!("{}/game.json", cdn.trim_end_matches('/'));
        match client
            .get(&url)
            .timeout(Duration::from_secs(20))
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => match resp.text().await {
                Ok(body) => match serde_json::from_str::<ManifestRoot>(&body) {
                    Ok(root) => return Ok((root, cdn.to_string())),
                    Err(e) => last_err = format!("Ошибка разбора game.json ({cdn}): {e}"),
                },
                Err(e) => last_err = format!("Ошибка чтения ответа ({cdn}): {e}"),
            },
            Ok(resp) => last_err = format!("Сервер {cdn} вернул статус {}", resp.status()),
            Err(e) => last_err = format!("Нет связи с {cdn}: {e}"),
        }
    }
    Err(format!(
        "Не удалось загрузить манифест обновлений Arizona RP: {last_err}"
    ))
}

fn commit_staged_file(staged: &Path, dest: &Path) -> Result<(), String> {
    let backup = dest.with_file_name(format!(
        "{}.previous-download",
        dest.file_name().and_then(|n| n.to_str()).unwrap_or("file")
    ));
    if backup.exists() {
        if backup.is_dir() {
            let _ = fs::remove_dir_all(&backup);
        } else {
            let _ = fs::remove_file(&backup);
        }
    }
    let had_dest = dest.exists();
    if had_dest {
        fs::rename(dest, &backup)
            .map_err(|e| format!("Не удалось заменить {}: {e}", dest.display()))?;
    }
    if let Err(err) = fs::rename(staged, dest) {
        if had_dest {
            let _ = fs::rename(&backup, dest);
        }
        return Err(format!("Ошибка перемещения {}: {err}", dest.display()));
    }
    if had_dest {
        if backup.is_dir() {
            let _ = fs::remove_dir_all(&backup);
        } else {
            let _ = fs::remove_file(&backup);
        }
    }
    Ok(())
}

async fn download_entry(
    client: &reqwest::Client,
    cdns: &[&str],
    entry: &ManifestEntry,
    dest: &Path,
    cancel: &AtomicBool,
    on_progress: &mut impl FnMut(u64),
) -> Result<(), String> {
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Не удалось создать папку {}: {e}", parent.display()))?;
    }

    let staged = dest.with_file_name(format!(
        "{}.part",
        dest.file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("download")
    ));

    let mut last_err = String::new();
    for cdn in cdns {
        if cancel.load(Ordering::Relaxed) {
            let _ = fs::remove_file(&staged);
            return Err("Загрузка отменена пользователем".to_string());
        }
        on_progress(0);
        let url = file_url(cdn, &entry.source_rel);
        let resp = match client.get(&url).send().await {
            Ok(r) if r.status().is_success() => r,
            Ok(r) => {
                last_err = format!("HTTP {} для {}", r.status(), entry.rel);
                continue;
            }
            Err(e) => {
                last_err = format!("Ошибка сети для {}: {e}", entry.rel);
                continue;
            }
        };

        let mut file = File::create(&staged)
            .map_err(|e| format!("Не удалось создать {}: {e}", staged.display()))?;
        let mut hasher = Md5::new();
        let mut stream = resp;
        let mut write_failed = false;
        let mut attempt_bytes: u64 = 0;

        loop {
            if cancel.load(Ordering::Relaxed) {
                drop(file);
                let _ = fs::remove_file(&staged);
                return Err("Загрузка отменена пользователем".to_string());
            }
            match tokio::time::timeout(Duration::from_secs(30), stream.chunk()).await {
                Ok(Ok(Some(bytes))) => {
                    if let Err(e) = file.write_all(&bytes) {
                        last_err = format!("Ошибка записи {}: {e}", entry.rel);
                        write_failed = true;
                        break;
                    }
                    hasher.update(&bytes);
                    attempt_bytes += bytes.len() as u64;
                    on_progress(attempt_bytes);
                }
                Ok(Ok(None)) => break,
                Ok(Err(e)) => {
                    last_err = format!("Обрыв загрузки {}: {e}", entry.rel);
                    write_failed = true;
                    break;
                }
                Err(_) => {
                    last_err = format!("Таймаут загрузки {}", entry.rel);
                    write_failed = true;
                    break;
                }
            }
        }

        drop(file);
        if write_failed {
            let _ = fs::remove_file(&staged);
            continue;
        }

        if !entry.hash.is_empty() {
            let actual = format!("{:x}", hasher.finalize());
            if !actual.eq_ignore_ascii_case(&entry.hash) {
                let _ = fs::remove_file(&staged);
                last_err = format!("Не совпал MD5 для {}", entry.rel);
                continue;
            }
        }

        commit_staged_file(&staged, dest)?;
        set_mtime(dest, entry.date);
        return Ok(());
    }

    let _ = fs::remove_file(&staged);
    Err(format!("Не удалось скачать {}: {last_err}", entry.rel))
}

fn resolve_game_dir(state: &tauri::State<'_, AppState>) -> Result<PathBuf, String> {
    let game_path = {
        let guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка чтения конфига".to_string())?;
        guard.game_path.trim().to_string()
    };
    if game_path.is_empty() {
        return Err("Сначала укажите папку с игрой Arizona RP.".to_string());
    }
    let dir = PathBuf::from(&game_path);
    if !dir.is_dir() {
        return Err(format!("Папка игры не найдена: {game_path}"));
    }
    Ok(dir)
}

#[tauri::command]
pub fn cancel_game_update(state: tauri::State<'_, AppState>) {
    state.update_cancel.store(true, Ordering::Relaxed);
}

#[tauri::command]
pub async fn check_game_updates(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<GameUpdateCheckResult, String> {
    let game_dir = resolve_game_dir(&state)?;
    let cancel = Arc::clone(&state.update_cancel);
    cancel.store(false, Ordering::Relaxed);

    let _ = app.emit(
        "game-update-progress",
        GameUpdateProgress {
            stage: "manifest".to_string(),
            files_done: 0,
            files_total: 0,
            bytes_done: 0,
            bytes_total: 0,
            current_file: "Загрузка манифеста Arizona RP...".to_string(),
            speed_bps: 0,
        },
    );

    let future_variant = state
        .config
        .lock()
        .map(|c| c.launch_params.new_graphics && !c.launch_params.weak_pc_ldo)
        .unwrap_or(false);
    let client = build_http_client()?;
    let (root, cdn_used) = fetch_manifest_with_fallback(&client, &cancel).await?;
    let flat = flatten_manifest(&root, future_variant);

    let app_clone = app.clone();
    let cancel_clone = Arc::clone(&cancel);
    let game_dir_clone = game_dir.clone();

    let plan = tokio::task::spawn_blocking(move || {
        build_local_plan(
            &flat,
            &game_dir_clone,
            &cancel_clone,
            Some(
                &|files_done, files_total, bytes_done, bytes_total, current: &str| {
                    let _ = app_clone.emit(
                        "game-update-progress",
                        GameUpdateProgress {
                            stage: "checking".to_string(),
                            files_done,
                            files_total,
                            bytes_done,
                            bytes_total,
                            current_file: current.to_string(),
                            speed_bps: 0,
                        },
                    );
                },
            ),
        )
    })
    .await
    .map_err(|e| format!("Ошибка потока проверки: {e}"))??;

    let sample_files: Vec<String> = plan
        .items
        .iter()
        .filter(|item| item.action == PlanAction::Download)
        .take(6)
        .map(|item| item.entry.rel.clone())
        .collect();

    let up_to_date = plan.download_count == 0 && plan.delete_count == 0;

    Ok(GameUpdateCheckResult {
        up_to_date,
        total_manifest_files: plan.total_manifest_files,
        ok_files: plan.ok_count,
        files_to_download: plan.download_count,
        download_bytes: plan.download_bytes,
        files_to_delete: plan.delete_count,
        date_fix_count: plan.date_fix_count,
        cdn_used,
        sample_files,
    })
}

#[tauri::command]
pub async fn install_game_updates(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<GameUpdateInstallResult, String> {
    if is_gta_running().await.unwrap_or(false) {
        return Err("Закройте GTA San Andreas перед установкой обновлений.".to_string());
    }
    let game_dir = resolve_game_dir(&state)?;
    let cancel = Arc::clone(&state.update_cancel);
    cancel.store(false, Ordering::Relaxed);

    let _ = app.emit(
        "game-update-progress",
        GameUpdateProgress {
            stage: "manifest".to_string(),
            files_done: 0,
            files_total: 0,
            bytes_done: 0,
            bytes_total: 0,
            current_file: "Подготовка списка файлов...".to_string(),
            speed_bps: 0,
        },
    );

    let future_variant = state
        .config
        .lock()
        .map(|c| c.launch_params.new_graphics && !c.launch_params.weak_pc_ldo)
        .unwrap_or(false);
    let client = build_http_client()?;
    let (root, cdn_used) = fetch_manifest_with_fallback(&client, &cancel).await?;
    let flat = flatten_manifest(&root, future_variant);

    let app_clone = app.clone();
    let cancel_clone = Arc::clone(&cancel);
    let game_dir_clone = game_dir.clone();

    let plan = tokio::task::spawn_blocking(move || {
        build_local_plan(
            &flat,
            &game_dir_clone,
            &cancel_clone,
            Some(
                &|files_done, files_total, bytes_done, bytes_total, current: &str| {
                    let _ = app_clone.emit(
                        "game-update-progress",
                        GameUpdateProgress {
                            stage: "checking".to_string(),
                            files_done,
                            files_total,
                            bytes_done,
                            bytes_total,
                            current_file: current.to_string(),
                            speed_bps: 0,
                        },
                    );
                },
            ),
        )
    })
    .await
    .map_err(|e| format!("Ошибка потока проверки: {e}"))??;

    if plan.download_count == 0 && plan.delete_count == 0 && plan.date_fix_count == 0 {
        return Ok(GameUpdateInstallResult {
            success: true,
            message: "Игра уже обновлена до последней версии.".to_string(),
            downloaded_files: 0,
            downloaded_bytes: 0,
            deleted_files: 0,
            fixed_dates: 0,
        });
    }

    let cdns: Vec<&str> = if cdn_used == DEFAULT_CDN_MAIN {
        vec![DEFAULT_CDN_MAIN, DEFAULT_CDN_RESERVE]
    } else {
        vec![DEFAULT_CDN_RESERVE, DEFAULT_CDN_MAIN]
    };

    let mut downloaded_files: usize = 0;
    let mut downloaded_bytes: u64 = 0;
    let mut deleted_files: usize = 0;
    let mut fixed_dates: usize = 0;

    let mut speed_window_start = Instant::now();
    let mut speed_window_bytes: u64 = 0;
    let mut current_speed: u64 = 0;

    for item in &plan.items {
        if cancel.load(Ordering::Relaxed) {
            return Err("Обновление отменено пользователем".to_string());
        }
        let dest = confined_join(&game_dir, &item.entry.rel)?;
        match item.action {
            PlanAction::Mkdir => {
                fs::create_dir_all(&dest)
                    .map_err(|e| format!("Не удалось создать папку {}: {e}", dest.display()))?;
            }
            PlanAction::Delete => {
                if dest.is_file() {
                    let _ = fs::remove_file(&dest);
                    deleted_files += 1;
                }
            }
            PlanAction::DateFix => {
                set_mtime(&dest, item.entry.date);
                fixed_dates += 1;
            }
            PlanAction::Download => {
                let rel_label = item.entry.rel.clone();
                let files_total = plan.download_count;
                let bytes_total = plan.download_bytes;

                let _ = app.emit(
                    "game-update-progress",
                    GameUpdateProgress {
                        stage: "downloading".to_string(),
                        files_done: downloaded_files,
                        files_total,
                        bytes_done: downloaded_bytes,
                        bytes_total,
                        current_file: rel_label.clone(),
                        speed_bps: current_speed,
                    },
                );

                let file_base_bytes = downloaded_bytes;
                let mut prev_attempt_bytes: u64 = 0;

                download_entry(
                    &client,
                    &cdns,
                    &item.entry,
                    &dest,
                    &cancel,
                    &mut |attempt_bytes| {
                        let delta = attempt_bytes.saturating_sub(prev_attempt_bytes);
                        prev_attempt_bytes = attempt_bytes;
                        downloaded_bytes = file_base_bytes + attempt_bytes;
                        speed_window_bytes += delta;
                        let elapsed = speed_window_start.elapsed();
                        if elapsed >= Duration::from_millis(250) {
                            current_speed =
                                (speed_window_bytes as f64 / elapsed.as_secs_f64()) as u64;
                            speed_window_start = Instant::now();
                            speed_window_bytes = 0;
                            let _ = app.emit(
                                "game-update-progress",
                                GameUpdateProgress {
                                    stage: "downloading".to_string(),
                                    files_done: downloaded_files,
                                    files_total,
                                    bytes_done: downloaded_bytes,
                                    bytes_total,
                                    current_file: rel_label.clone(),
                                    speed_bps: current_speed,
                                },
                            );
                        }
                    },
                )
                .await?;

                downloaded_files += 1;
                let _ = app.emit(
                    "game-update-progress",
                    GameUpdateProgress {
                        stage: "downloading".to_string(),
                        files_done: downloaded_files,
                        files_total,
                        bytes_done: downloaded_bytes,
                        bytes_total,
                        current_file: rel_label,
                        speed_bps: current_speed,
                    },
                );
            }
        }
    }

    let summary = if downloaded_files > 0 {
        format!(
            "Обновление завершено: скачано {downloaded_files} файлов ({:.1} МБ)",
            downloaded_bytes as f64 / 1_048_576.0
        )
    } else {
        "Файлы игры синхронизированы с официальным сервером.".to_string()
    };

    Ok(GameUpdateInstallResult {
        success: true,
        message: summary,
        downloaded_files,
        downloaded_bytes,
        deleted_files,
        fixed_dates,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::SystemTime;

    #[test]
    fn flattens_manifest_respecting_variants_and_res() {
        let json = r#"{
            "data": [
                {"type":"dir","name":"models","data":[
                    {"type":"file","name":"trees_def.img","install_as":"trees.img","size":10,"hash":"aaa","date_change":100,"variant_tag":"default"},
                    {"type":"file","name":"trees_fut.img","install_as":"trees.img","size":20,"hash":"bbb","date_change":100,"variant_tag":"future"}
                ]},
                {"type":"res","name":"optional","data":[
                    {"type":"file","name":"skip.ini","size":5,"hash":"ccc","date_change":10}
                ]},
                {"type":"check","name":"gta_sa.exe","size":4,"hash":"ddd","date_change":50}
            ]
        }"#;
        let root: ManifestRoot = serde_json::from_str(json).expect("valid manifest json");
        let flat = flatten_manifest(&root, false);
        assert_eq!(flat.files, 2);
        assert_eq!(flat.bytes, 14);
        let trees = flat
            .entries
            .iter()
            .find(|e| e.rel == "models/trees.img")
            .expect("trees entry");
        assert_eq!(trees.source_rel, "models/trees_def.img");
        assert_eq!(trees.hash, "aaa");
    }

    #[test]
    fn blocks_path_traversal_in_manifest() {
        let root = Path::new(r"C:\Games\Arizona");
        assert!(confined_join(root, "../Windows/system32").is_err());
        assert!(confined_join(root, "/abs/path").is_err());
        assert!(confined_join(root, "C:evil.dll").is_err());
        assert!(confined_join(root, "models/gta3.img").is_ok());
    }

    #[test]
    fn plans_missing_and_mismatched_files_safely() {
        let dir = std::env::temp_dir().join(format!(
            "az-kutuzov-upd-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("mkdir");
        fs::write(dir.join("ok.bin"), b"12345").expect("write ok");
        fs::write(dir.join("bad.bin"), b"12").expect("write bad");
        fs::write(dir.join("user_mod.lua"), b"-- keep me").expect("write mod");

        let flat = FlatManifest {
            entries: vec![
                ManifestEntry {
                    rel: "ok.bin".into(),
                    source_rel: "ok.bin".into(),
                    kind: EntryKind::File,
                    size: 5,
                    hash: String::new(),
                    date: 0,
                    res: false,
                },
                ManifestEntry {
                    rel: "bad.bin".into(),
                    source_rel: "bad.bin".into(),
                    kind: EntryKind::File,
                    size: 9,
                    hash: String::new(),
                    date: 0,
                    res: false,
                },
                ManifestEntry {
                    rel: "missing.bin".into(),
                    source_rel: "missing.bin".into(),
                    kind: EntryKind::File,
                    size: 4,
                    hash: String::new(),
                    date: 0,
                    res: false,
                },
            ],
            files: 3,
            bytes: 18,
        };

        let cancel = AtomicBool::new(false);
        let plan = build_local_plan::<fn(usize, usize, u64, u64, &str)>(&flat, &dir, &cancel, None)
            .expect("plan");
        assert_eq!(plan.download_count, 2);
        assert_eq!(plan.download_bytes, 13);
        assert_eq!(plan.ok_count, 1);
        assert_eq!(plan.delete_count, 0);

        let _ = fs::remove_dir_all(&dir);
    }
}
