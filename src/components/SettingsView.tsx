import { Check, Download, FolderOpen, RefreshCw } from "lucide-react";
import type { GameCheckStatus, LauncherConfig, LaunchParams } from "../types";
import { WALLPAPER_PRESETS } from "../wallpapers";

interface SettingsViewProps {
  config: LauncherConfig;
  gameCheck: GameCheckStatus | null;
  onUpdateConfig: (next: LauncherConfig) => void;
  onPickGameDir: () => void;
  onImportOfficial: () => void;
  onRecheckGame: () => void;
  onOpenGameFolder: () => void;
  onOpenConfigFolder: () => void;
}

const MEMORY_OPTIONS = [1024, 2048, 3072, 4096];

const LAUNCH_FLAG_ITEMS: Array<{ key: keyof LaunchParams; label: string }> = [
  { key: "widescreen", label: "Широкий экран" },
  { key: "autologin", label: "Автологин (-x)" },
  { key: "windowMode", label: "Оконный режим" },
  { key: "oldWindow", label: "Старое окно" },
  { key: "enableGrass", label: "Растительность" },
  { key: "authCefEnable", label: "CEF-авторизация" },
  { key: "weakPcLdo", label: "Режим слабого ПК" },
  { key: "allowHdr", label: "HDR-разрешение" },
  { key: "seasons", label: "Времена года" },
  { key: "showDialogIds", label: "ID диалогов" },
];

export function SettingsView({
  config,
  gameCheck,
  onUpdateConfig,
  onPickGameDir,
  onImportOfficial,
  onRecheckGame,
  onOpenGameFolder,
  onOpenConfigFolder,
}: SettingsViewProps) {
  function updateLaunchParam<K extends keyof LaunchParams>(key: K, value: LaunchParams[K]) {
    const nextParams: LaunchParams = { ...config.launchParams, [key]: value };
    if (key === "windowMode" && value === true) {
      nextParams.oldWindow = false;
    }
    if (key === "oldWindow" && value === true) {
      nextParams.windowMode = false;
    }
    onUpdateConfig({ ...config, launchParams: nextParams });
  }

  return (
    <section className="panel-surface">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Настройки лаунчера</h2>
          <p className="panel-subtitle">
            Arizona Launcher by Kutuzov · v1.1.0 · Изменения сохраняются автоматически
          </p>
        </div>

        <div className="filter-group">
          <button type="button" className="btn-ghost" onClick={onImportOfficial}>
            <Download size={13} />
            <span>Импорт из официального лаунчера</span>
          </button>
          <button type="button" className="btn-ghost" onClick={onOpenConfigFolder}>
            <FolderOpen size={13} />
            <span>Папка настроек</span>
          </button>
        </div>
      </div>

      <div className="scroll-body">
        <div className="settings-stack">
          <div className="settings-section">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span className="section-heading">Папка с игрой Arizona RP</span>
              <span
                style={{
                  fontSize: 12,
                  color: gameCheck?.valid ? "var(--ok)" : "var(--warn)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                {gameCheck?.valid ? (
                  <>
                    <Check size={13} /> Готова к запуску
                  </>
                ) : (
                  "Требуется указать папку с gta_sa.exe"
                )}
              </span>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <div className="dock-input-wrap" style={{ flex: 1 }}>
                <input
                  type="text"
                  className="dock-input mono"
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
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span className="section-heading">Фон лаунчера</span>
              <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                {WALLPAPER_PRESETS.find((w) => w.id === config.appearance.wallpaperId)?.label ??
                  "Горная дорога"}
              </span>
            </div>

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
            <span className="section-heading">Параметры запуска gta_sa.exe</span>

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
                    <span>{item.label}</span>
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
        </div>
      </div>
    </section>
  );
}
