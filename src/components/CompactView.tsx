import { Loader2, Maximize2, Minus, Play, Plus, RefreshCw, Snowflake, X } from "lucide-react";
import { closeWindow, minimizeWindow } from "../api";
import type { GamePhase, LauncherConfig, LaunchParams, SavedLogin, ServerInfo } from "../types";
import { MiniSnowCap, PillFrostOverlay } from "./FrostDecor";

interface CompactViewProps {
  config: LauncherConfig;
  servers: ServerInfo[];
  selectedServer: ServerInfo | null;
  serversLoading: boolean;
  gamePhase: GamePhase;
  launching: boolean;
  onNicknameChange: (nick: string) => void;
  onNicknameCommit: () => void;
  onSelectServer: (num: number) => void;
  onRefreshServers: () => void;
  onAddSavedLogin: () => void;
  onApplySavedLogin: (entry: SavedLogin) => void;
  onUpdateLaunchParam: <K extends keyof LaunchParams>(key: K, value: LaunchParams[K]) => void;
  onToggleWinter: () => void;
  onExitCompact: () => void;
  onLaunch: () => void;
}

const COMPACT_FLAGS: Array<{ key: keyof LaunchParams; label: string }> = [
  { key: "widescreen", label: "Широкий экран" },
  { key: "autologin", label: "Автологин" },
  { key: "weakPcLdo", label: "Слабый ПК" },
  { key: "windowMode", label: "Оконный режим" },
  { key: "enableGrass", label: "Растительность" },
  { key: "seasons", label: "Времена года" },
  { key: "oldWindow", label: "Старое окно" },
];

const MEMORY_OPTIONS = [1024, 2048, 3072, 4096];

function padNum(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function CompactView({
  config,
  servers,
  selectedServer,
  serversLoading,
  gamePhase,
  launching,
  onNicknameChange,
  onNicknameCommit,
  onSelectServer,
  onRefreshServers,
  onAddSavedLogin,
  onApplySavedLogin,
  onUpdateLaunchParam,
  onToggleWinter,
  onExitCompact,
  onLaunch,
}: CompactViewProps) {
  const winter = config.appearance.winterMode;
  const playPhase: GamePhase = launching ? "starting" : gamePhase;
  const isBooting = playPhase === "starting" || playPhase === "connecting";

  const activeSavedId =
    config.savedLogins.find(
      (entry) =>
        entry.serverNumber === config.selectedServer &&
        entry.nickname.toLowerCase() === config.nickname.trim().toLowerCase(),
    )?.id ?? "";

  return (
    <div className="compact-shell">
      <header className="compact-titlebar" data-tauri-drag-region>
        <div className="compact-brand" data-tauri-drag-region>
          <div className={`vegas-logo compact ${winter ? "frosted" : ""}`} aria-hidden="true">
            <svg viewBox="0 0 36 36" className="vegas-logo-svg" aria-hidden="true">
              <defs>
                <linearGradient id="vegasCompactNormal" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="55%" stopColor="#0ea5e9" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
                <linearGradient id="vegasCompactIce" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#eff9ff" />
                  <stop offset="100%" stopColor="#72c5f8" />
                </linearGradient>
              </defs>
              <rect
                x="1.5"
                y="1.5"
                width="33"
                height="33"
                rx="3"
                fill="#05070c"
                stroke={winter ? "url(#vegasCompactIce)" : "url(#vegasCompactNormal)"}
                strokeWidth="3"
              />
              <path
                d="M11.6 9.2 H15.2 V16.9 L22.1 9.2 H26.6 L19.1 17.5 L27.0 26.8 H22.4 L16.5 19.8 L15.2 21.2 V26.8 H11.6 Z"
                fill={winter ? "url(#vegasCompactIce)" : "url(#vegasCompactNormal)"}
              />
            </svg>
          </div>
          <span className="compact-title" data-tauri-drag-region>
            Arizona Launcher
          </span>
        </div>

        <div className="compact-win-actions">
          <button
            type="button"
            className={`win-btn ${winter ? "compact-winter-on" : ""}`}
            title={winter ? "Отключить зимний режим" : "Включить зимний режим"}
            onClick={onToggleWinter}
          >
            <Snowflake size={13} />
          </button>
          <button
            type="button"
            className="win-btn"
            title="Вернуться в полный режим"
            onClick={onExitCompact}
          >
            <Maximize2 size={12} />
          </button>
          <button
            type="button"
            className="win-btn"
            title="Свернуть"
            onClick={() => void minimizeWindow()}
          >
            <Minus size={13} />
          </button>
          <button
            type="button"
            className="win-btn close"
            title="Закрыть"
            onClick={() => void closeWindow()}
          >
            <X size={13} />
          </button>
        </div>
      </header>

      <div className="compact-body">
        <div className="compact-form">
          <label className="compact-row">
            <span className="compact-label">Никнейм</span>
            <div className="dock-input-wrap compact-control">
              <input
                type="text"
                className="dock-input"
                maxLength={20}
                autoComplete="off"
                spellCheck={false}
                placeholder="Name_Surname"
                value={config.nickname}
                onChange={(e) => onNicknameChange(e.target.value)}
                onBlur={onNicknameCommit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    onNicknameCommit();
                    onLaunch();
                  }
                }}
              />
            </div>
          </label>

          <label className="compact-row">
            <span className="compact-label">Сервер</span>
            <div className="compact-control-group">
              <select
                className="compact-select"
                value={config.selectedServer}
                onChange={(e) => onSelectServer(Number(e.target.value))}
              >
                {servers.map((srv) => (
                  <option key={srv.number} value={srv.number}>
                    {srv.isViceCity ? "VC" : padNum(srv.number)} · {srv.name} ({srv.online}/
                    {srv.maxPlayers})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="compact-icon-btn"
                title="Обновить онлайн"
                disabled={serversLoading}
                onClick={onRefreshServers}
              >
                <RefreshCw size={13} className={serversLoading ? "spin" : ""} />
              </button>
            </div>
          </label>

          <label className="compact-row">
            <span className="compact-label">Избранные</span>
            <div className="compact-control-group">
              <select
                className="compact-select"
                value={activeSavedId}
                onChange={(e) => {
                  const found = config.savedLogins.find((x) => x.id === e.target.value);
                  if (found) onApplySavedLogin(found);
                }}
              >
                <option value="">
                  {config.savedLogins.length > 0 ? "Выбрать вход" : "Нет избранных"}
                </option>
                {config.savedLogins.map((entry) => {
                  const srv = servers.find((s) => s.number === entry.serverNumber);
                  const srvLabel = srv
                    ? `${srv.isViceCity ? "VC" : padNum(srv.number)} · ${srv.name}`
                    : `№${padNum(entry.serverNumber)}`;
                  return (
                    <option key={entry.id} value={entry.id}>
                      {entry.nickname} — {srvLabel}
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                className="compact-icon-btn accent"
                title="Сохранить текущий ник и сервер"
                onClick={onAddSavedLogin}
              >
                <Plus size={14} />
              </button>
            </div>
          </label>
        </div>

        <div className={`compact-status-line tabular ${winter ? "frosted" : ""}`}>
          <PillFrostOverlay active={winter} />
          <span className="status-dot" style={{ position: "relative", zIndex: 2 }} />
          <span style={{ position: "relative", zIndex: 2 }}>
            {selectedServer
              ? `[${selectedServer.isViceCity ? "VC" : padNum(selectedServer.number)}] ${selectedServer.name} · ${selectedServer.online} / ${selectedServer.maxPlayers} онлайн`
              : "Загрузка информации о сервере..."}
          </span>
        </div>

        <div className="play-btn-wrap" style={{ marginTop: 2 }}>
          <MiniSnowCap active={winter} variant="button" />
          <button
            type="button"
            className={`play-btn compact-play phase-${playPhase} ${winter ? "frosted" : ""}`}
            disabled={isBooting}
            onClick={onLaunch}
          >
            {playPhase === "starting" ? (
              <>
                <Loader2 size={15} className="spin" />
                <span>Запуск...</span>
              </>
            ) : playPhase === "connecting" ? (
              <>
                <span className="play-connect-ring" aria-hidden="true" />
                <span>Вход...</span>
              </>
            ) : playPhase === "in_game" ? (
              <>
                <span className="play-live-dot" aria-hidden="true" />
                <span>В игре</span>
              </>
            ) : (
              <>
                <Play size={14} fill="currentColor" />
                <span>Играть</span>
              </>
            )}
          </button>
        </div>

        <div className="compact-flags-grid">
          {COMPACT_FLAGS.map((item) => {
            const on = Boolean(config.launchParams[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                className={`compact-flag-btn ${on ? "on" : ""}`}
                onClick={() => onUpdateLaunchParam(item.key, !on as never)}
              >
                <span className="compact-dot" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="compact-ram-wrap">
            <span className="compact-ram-label">RAM</span>
            <select
              className="compact-ram-select tabular"
              value={config.launchParams.memoryMb}
              onChange={(e) => onUpdateLaunchParam("memoryMb", Number(e.target.value))}
            >
              {MEMORY_OPTIONS.map((mb) => (
                <option key={mb} value={mb}>
                  {mb} МБ
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
