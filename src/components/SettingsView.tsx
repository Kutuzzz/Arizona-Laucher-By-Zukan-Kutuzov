import { CheckCircle2, Download, FolderOpen, Loader2, RefreshCw, X } from "lucide-react";
import type {
  GameCheckStatus,
  GameUpdateCheckResult,
  GameUpdateProgress,
  LauncherConfig,
  LaunchParams,
} from "../types";
import { WALLPAPER_PRESETS } from "../wallpapers";
import { PanelFrostDecor } from "./FrostDecor";

interface SettingsViewProps {
  config: LauncherConfig;
  gameCheck: GameCheckStatus | null;
  winterMode: boolean;
  updateCheck: GameUpdateCheckResult | null;
  updateProgress: GameUpdateProgress | null;
  updateBusy: "idle" | "checking" | "installing";
  onUpdateConfig: (next: LauncherConfig) => void;
  onPickGameDir: () => void;
  onRecheckGame: () => void;
  onOpenGameFolder: () => void;
  onCheckUpdates: () => void;
  onInstallUpdates: () => void;
  onCancelUpdate: () => void;
  onToggleCompactMode: (compact: boolean) => void;
  onToggleOfficialSettingsSync: (enabled: boolean) => void;
}

const MEMORY_OPTIONS = [1024, 2048, 3072, 4096];

const LAUNCH_FLAG_ITEMS: Array<{ key: keyof LaunchParams; label: string; hint?: string }> = [
  {
    key: "skipMonitorDialog",
    label: "Пропускать выбор монитора",
    hint: "Без окна выбора экрана и разрешения на 2+ мониторах",
  },
  {
    key: "autologin",
    label: "Автологин",
    hint: "Введите пароль 1 раз в игре — Arizona сохранит его сама (-x)",
  },
  {
    key: "weakPcLdo",
    label: "Режим слабого ПК",
    hint: "Упрощённые текстуры и графика для слабых ПК (-t)",
  },
  {
    key: "newGraphics",
    label: "Новые текстуры",
    hint: "Улучшенная графика и деревья (-trees_new)",
  },
  { key: "preloadLdo", label: "Предзагрузка", hint: "Оптимизация подгрузки моделей (-ldo)" },
  { key: "widescreen", label: "Широкий экран" },
  { key: "windowMode", label: "Оконный режим" },
  { key: "oldWindow", label: "Старое окно" },
  { key: "enableGrass", label: "Растительность" },
  { key: "authCefEnable", label: "CEF-авторизация" },
  { key: "oldResolution", label: "Устаревшие разрешения" },
  { key: "allowHdr", label: "HDR-разрешение" },
  { key: "seasons", label: "Времена года" },
  { key: "showDialogIds", label: "ID диалогов" },
];

function formatBytes(bytes: number): string {
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} ГБ`;
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} МБ`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${bytes} Б`;
}

export function SettingsView({
  config,
  gameCheck,
  winterMode,
  updateCheck,
  updateProgress,
  updateBusy,
  onUpdateConfig,
  onPickGameDir,
  onRecheckGame,
  onOpenGameFolder,
  onCheckUpdates,
  onInstallUpdates,
  onCancelUpdate,
  onToggleCompactMode,
  onToggleOfficialSettingsSync,
}: SettingsViewProps) {
  function updateLaunchParam<K extends keyof LaunchParams>(key: K, value: LaunchParams[K]) {
    const nextParams: LaunchParams = { ...config.launchParams, [key]: value };
    if (key === "windowMode" && value === true) {
      nextParams.oldWindow = false;
    }
    if (key === "oldWindow" && value === true) {
      nextParams.windowMode = false;
    }
    if (key === "weakPcLdo" && value === true) {
      nextParams.newGraphics = false;
    }
    if (key === "newGraphics" && value === true) {
      nextParams.weakPcLdo = false;
    }
    onUpdateConfig({ ...config, launchParams: nextParams });
  }

  const progPct =
    updateProgress && updateProgress.bytesTotal > 0
      ? Math.min(100, Math.round((updateProgress.bytesDone / updateProgress.bytesTotal) * 100))
      : updateProgress && updateProgress.filesTotal > 0
        ? Math.min(100, Math.round((updateProgress.filesDone / updateProgress.filesTotal) * 100))
        : 0;

  return (
    <section className={`panel-surface ${winterMode ? "frosted" : ""}`}>
      <PanelFrostDecor active={winterMode} variant="panel" />

      <div className="panel-header">
        <div>
          <h2 className="panel-title">Настройки лаунчера</h2>
          <p className="panel-subtitle">Arizona Launcher by Kutuzov · v1.5.0</p>
        </div>
      </div>

      <div className="scroll-body">
        <div className="settings-stack">
          <div className="settings-section">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span className="section-heading">Папка с игрой Arizona RP</span>
              {gameCheck && !gameCheck.valid && (
                <span style={{ fontSize: 12, color: "var(--warn)" }}>
                  Требуется указать папку с gta_sa.exe
                </span>
              )}
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <div className="dock-input-wrap" style={{ flex: 1 }}>
                <input
                  type="text"
                  className="dock-input mono"
                  autoComplete="off"
                  spellCheck={false}
                  style={{ fontSize: 12.5 }}
                  placeholder="C:\Games\Arizona launcher"
                  value={config.gamePath}
                  onChange={(e) => onUpdateConfig({ ...config, gamePath: e.target.value })}
                />
              </div>
              <button type="button" className="btn-accent-sm" onClick={onPickGameDir}>
                Выбрать папку
              </button>
              <button type="button" className="btn-ghost" onClick={onRecheckGame}>
                <RefreshCw size={13} />
                <span>Проверить</span>
              </button>
              <button type="button" className="btn-ghost" onClick={onOpenGameFolder}>
                <FolderOpen size={13} />
              </button>
            </div>
          </div>

          <div className="settings-section">
            <span className="section-heading">Фон лаунчера</span>

            <div className="wallpaper-grid-compact">
              {WALLPAPER_PRESETS.map((wp) => {
                const active = config.appearance.wallpaperId === wp.id;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    className={`wp-thumb-compact ${active ? "selected" : ""}`}
                    style={{ backgroundImage: `url('${wp.url}')` }}
                    title={wp.label}
                    onClick={() =>
                      onUpdateConfig({
                        ...config,
                        appearance: { ...config.appearance, wallpaperId: wp.id },
                      })
                    }
                  >
                    <span>{wp.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="settings-section">
            <span className="section-heading">Режим интерфейса</span>
            <div className="toggle-grid">
              <div className="toggle-row">
                <div>
                  <div style={{ fontWeight: 500 }}>Компактный режим</div>
                  <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                    Небольшое окно быстрого запуска
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch-btn ${config.appearance.compactMode ? "on" : ""}`}
                  onClick={() => onToggleCompactMode(!config.appearance.compactMode)}
                >
                  <span className="switch-knob" />
                </button>
              </div>

              <div className="toggle-row">
                <div>
                  <div style={{ fontWeight: 500 }}>Сезон ловли на главном экране</div>
                  <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                    Показывать текущий сезон под названием сервера
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch-btn ${config.appearance.showSeasonOnHome ? "on" : ""}`}
                  onClick={() =>
                    onUpdateConfig({
                      ...config,
                      appearance: {
                        ...config.appearance,
                        showSeasonOnHome: !config.appearance.showSeasonOnHome,
                      },
                    })
                  }
                >
                  <span className="switch-knob" />
                </button>
              </div>
            </div>
          </div>

          <div className="settings-section">
            <span className="section-heading">Параметры запуска gta_sa.exe</span>

            <div className="toggle-row">
              <div>
                <div style={{ fontWeight: 500 }}>Брать настройки из официального лаунчера</div>
                <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                  Подтягивает настройки официального лаунчера по умолчанию; любые правки здесь
                  сохраняются поверх них
                </div>
              </div>
              <button
                type="button"
                className={`switch-btn ${config.useOfficialSettings ? "on" : ""}`}
                onClick={() => onToggleOfficialSettingsSync(!config.useOfficialSettings)}
              >
                <span className="switch-knob" />
              </button>
            </div>

            <div>
              <div className="dock-field-label">Выделение памяти (RAM)</div>
              <div className="filter-group" style={{ marginTop: 4 }}>
                {MEMORY_OPTIONS.map((mb) => (
                  <button
                    key={mb}
                    type="button"
                    className={`btn-ghost tabular ${config.launchParams.memoryMb === mb ? "active" : ""}`}
                    style={{ flex: 1, justifyContent: "center" }}
                    onClick={() => updateLaunchParam("memoryMb", mb)}
                  >
                    {mb} МБ
                  </button>
                ))}
              </div>
            </div>

            <div className="toggle-grid">
              {LAUNCH_FLAG_ITEMS.map((item) => {
                const enabled = Boolean(config.launchParams[item.key]);
                return (
                  <div key={item.key} className="toggle-row">
                    <div>
                      <div>{item.label}</div>
                      {item.hint && (
                        <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                          {item.hint}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className={`switch-btn ${enabled ? "on" : ""}`}
                      onClick={() => updateLaunchParam(item.key, !enabled as never)}
                    >
                      <span className="switch-knob" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="settings-section">
            <div className="update-head-row">
              <div>
                <span className="section-heading">Обновление игры</span>
                <p className="update-subtext">
                  {updateBusy === "checking"
                    ? "Сверяем файлы игры с официальным сервером Arizona RP..."
                    : updateBusy === "installing"
                      ? "Скачиваем и проверяем обновлённые файлы..."
                      : updateCheck === null
                        ? "Проверка и установка официальных обновлений клиента Arizona RP"
                        : updateCheck.upToDate
                          ? "Установлена актуальная версия игры"
                          : `Доступно обновление: ${updateCheck.filesToDownload} файлов (${formatBytes(updateCheck.downloadBytes)})`}
                </p>
              </div>

              <div className="filter-group">
                {updateBusy !== "idle" ? (
                  <button type="button" className="btn-ghost" onClick={onCancelUpdate}>
                    <X size={13} />
                    <span>Отменить</span>
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn-ghost" onClick={onCheckUpdates}>
                      <RefreshCw size={13} />
                      <span>Проверить обновления</span>
                    </button>
                    {updateCheck && !updateCheck.upToDate && (
                      <button type="button" className="btn-accent-sm" onClick={onInstallUpdates}>
                        <Download size={13} />
                        <span>Установить ({formatBytes(updateCheck.downloadBytes)})</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="toggle-row">
              <div>
                <div style={{ fontWeight: 500 }}>
                  Автоматически проверять и догружать при запуске
                </div>
                <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                  При старте лаунчера проверять файлы игры и автоматически скачивать недостающие
                </div>
              </div>
              <button
                type="button"
                className={`switch-btn ${config.autoUpdateOnLaunch ? "on" : ""}`}
                onClick={() =>
                  onUpdateConfig({
                    ...config,
                    autoUpdateOnLaunch: !config.autoUpdateOnLaunch,
                  })
                }
              >
                <span className="switch-knob" />
              </button>
            </div>

            {updateBusy !== "idle" && updateProgress && (
              <div className="update-progress-box">
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${progPct}%` }} />
                </div>
                <div className="update-progress-meta tabular">
                  <span className="update-current-file">
                    <Loader2 size={12} className="spin" />
                    <span>{updateProgress.currentFile || "Обработка..."}</span>
                  </span>
                  <span>
                    {updateBusy === "installing"
                      ? `${updateProgress.filesDone}/${updateProgress.filesTotal} · ${formatBytes(updateProgress.bytesDone)} / ${formatBytes(updateProgress.bytesTotal)}${updateProgress.speedBps > 0 ? ` · ${formatBytes(updateProgress.speedBps)}/с` : ""}`
                      : `${progPct}%`}
                  </span>
                </div>
              </div>
            )}

            {updateBusy === "idle" && updateCheck && updateCheck.upToDate && (
              <div className="update-ok-banner">
                <CheckCircle2 size={14} />
                <span>Все официальные файлы Arizona RP актуальны — обновление не требуется.</span>
              </div>
            )}

            {updateBusy === "idle" &&
              updateCheck &&
              !updateCheck.upToDate &&
              updateCheck.sampleFiles.length > 0 && (
                <div className="update-files-preview mono">
                  {updateCheck.sampleFiles.map((file) => (
                    <span key={file} className="update-file-pill">
                      {file}
                    </span>
                  ))}
                  {updateCheck.filesToDownload > updateCheck.sampleFiles.length && (
                    <span className="update-file-pill muted">
                      +{updateCheck.filesToDownload - updateCheck.sampleFiles.length} ещё
                    </span>
                  )}
                </div>
              )}
          </div>
        </div>
      </div>
    </section>
  );
}
