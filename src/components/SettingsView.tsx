import { Check, Download, FolderOpen, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import type { GameCheckStatus, LauncherConfig, LaunchParams, PlayerProfile } from "../types";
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
  onUploadWallpaper: () => void;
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
  onUploadWallpaper,
}: SettingsViewProps) {
  const [newProfileLabel, setNewProfileLabel] = useState("");
  const [newProfileNick, setNewProfileNick] = useState("");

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

  function addProfile() {
    const label = newProfileLabel.trim() || `Профиль ${config.profiles.length + 1}`;
    const nick = newProfileNick.trim();
    if (!nick) return;
    const id = `profile-${Date.now()}`;
    const created: PlayerProfile = {
      id,
      label,
      nickname: nick,
      serverNumber: config.selectedServer,
    };
    onUpdateConfig({
      ...config,
      profiles: [...config.profiles, created],
      activeProfileId: id,
      nickname: nick,
    });
    setNewProfileLabel("");
    setNewProfileNick("");
  }

  function selectProfile(profile: PlayerProfile) {
    onUpdateConfig({
      ...config,
      activeProfileId: profile.id,
      nickname: profile.nickname || config.nickname,
      selectedServer: profile.serverNumber || config.selectedServer,
    });
  }

  function removeProfile(id: string) {
    if (config.profiles.length <= 1) return;
    const remaining = config.profiles.filter((p) => p.id !== id);
    const nextActive =
      config.activeProfileId === id
        ? remaining[0]
        : (remaining.find((p) => p.id === config.activeProfileId) ?? remaining[0]);
    onUpdateConfig({
      ...config,
      profiles: remaining,
      activeProfileId: nextActive.id,
      nickname: nextActive.nickname || config.nickname,
      selectedServer: nextActive.serverNumber || config.selectedServer,
    });
  }

  return (
    <section className="panel-surface">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Настройки лаунчера</h2>
          <p className="panel-subtitle">
            Arizona Launcher by Kutuzov · v1.0.0 · Изменения сохраняются автоматически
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
        <div className="settings-grid">
          {/* Game directory & integrity */}
          <div className="settings-section full-span">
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

          {/* Launch Flags & RAM */}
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

          {/* Profiles & Tray Behavior */}
          <div className="settings-section">
            <span className="section-heading">Профили и поведение окна</span>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {config.profiles.map((p) => {
                const active = p.id === config.activeProfileId;
                return (
                  <div
                    key={p.id}
                    className="toggle-row"
                    style={{
                      borderColor: active ? "var(--accent-border)" : undefined,
                      background: active ? "var(--accent-soft)" : undefined,
                    }}
                  >
                    <button
                      type="button"
                      style={{
                        border: "none",
                        background: "transparent",
                        textAlign: "left",
                        cursor: "pointer",
                        flex: 1,
                      }}
                      onClick={() => selectProfile(p)}
                    >
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{p.label}</div>
                      <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                        {p.nickname || "Ник не задан"} · Сервер #{p.serverNumber}
                      </div>
                    </button>
                    {config.profiles.length > 1 && (
                      <button
                        type="button"
                        className="star-btn"
                        title="Удалить профиль"
                        onClick={() => removeProfile(p.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 6 }}>
              <div className="dock-input-wrap" style={{ height: 34 }}>
                <input
                  type="text"
                  className="dock-input"
                  style={{ fontSize: 12 }}
                  placeholder="Название (Твинк)"
                  value={newProfileLabel}
                  onChange={(e) => setNewProfileLabel(e.target.value)}
                />
              </div>
              <div className="dock-input-wrap" style={{ height: 34 }}>
                <input
                  type="text"
                  className="dock-input"
                  style={{ fontSize: 12 }}
                  placeholder="Никнейм"
                  value={newProfileNick}
                  onChange={(e) => setNewProfileNick(e.target.value)}
                />
              </div>
              <button type="button" className="btn-ghost" onClick={addProfile}>
                <Plus size={14} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 4 }}>
              <div className="toggle-row">
                <span>Сворачивать в трей при запуске игры</span>
                <button
                  type="button"
                  className={`switch-btn ${config.behavior.minimizeToTrayOnLaunch ? "on" : ""}`}
                  onClick={() =>
                    onUpdateConfig({
                      ...config,
                      behavior: {
                        ...config.behavior,
                        minimizeToTrayOnLaunch: !config.behavior.minimizeToTrayOnLaunch,
                      },
                    })
                  }
                >
                  <span className="switch-knob" />
                </button>
              </div>
              <div className="toggle-row">
                <span>Сворачивать в трей вместо закрытия</span>
                <button
                  type="button"
                  className={`switch-btn ${config.behavior.closeToTray ? "on" : ""}`}
                  onClick={() =>
                    onUpdateConfig({
                      ...config,
                      behavior: {
                        ...config.behavior,
                        closeToTray: !config.behavior.closeToTray,
                      },
                    })
                  }
                >
                  <span className="switch-knob" />
                </button>
              </div>
            </div>
          </div>

          {/* Appearance & Winter Mode */}
          <div className="settings-section full-span">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span className="section-heading">Оформление, фон и зимняя тема</span>
              <button type="button" className="btn-ghost" onClick={onUploadWallpaper}>
                <Upload size={13} />
                <span>Загрузить свою картинку</span>
              </button>
            </div>

            <div className="wallpaper-grid">
              {WALLPAPER_PRESETS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  className={`wp-card ${config.appearance.wallpaperId === wp.id ? "selected" : ""}`}
                  style={{ backgroundImage: `url('${wp.url}')` }}
                  onClick={() =>
                    onUpdateConfig({
                      ...config,
                      appearance: { ...config.appearance, wallpaperId: wp.id },
                    })
                  }
                >
                  <span>{wp.label}</span>
                </button>
              ))}
            </div>

            <div className="toggle-grid" style={{ marginTop: 2 }}>
              <div className="toggle-row">
                <span>Зимняя тема (переключаемая)</span>
                <button
                  type="button"
                  className={`switch-btn ${config.appearance.winterMode ? "on" : ""}`}
                  onClick={() =>
                    onUpdateConfig({
                      ...config,
                      appearance: {
                        ...config.appearance,
                        winterMode: !config.appearance.winterMode,
                      },
                    })
                  }
                >
                  <span className="switch-knob" />
                </button>
              </div>

              <div className="toggle-row">
                <span>Лёгкий снег в зимней теме</span>
                <button
                  type="button"
                  className={`switch-btn ${config.appearance.snowEffect ? "on" : ""}`}
                  onClick={() =>
                    onUpdateConfig({
                      ...config,
                      appearance: {
                        ...config.appearance,
                        snowEffect: !config.appearance.snowEffect,
                      },
                    })
                  }
                >
                  <span className="switch-knob" />
                </button>
              </div>
            </div>

            <div>
              <div className="dock-field-label">Фон при включении зимней темы</div>
              <div className="filter-group" style={{ marginTop: 4 }}>
                {[
                  { id: "winter-highway", label: "Зимняя горная дорога" },
                  { id: "winter-city", label: "Зимний ночной город" },
                  { id: "keep-current", label: "Оставить текущий фон" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`btn-ghost ${config.appearance.winterWallpaperMode === opt.id ? "active" : ""}`}
                    onClick={() =>
                      onUpdateConfig({
                        ...config,
                        appearance: { ...config.appearance, winterWallpaperMode: opt.id },
                      })
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
