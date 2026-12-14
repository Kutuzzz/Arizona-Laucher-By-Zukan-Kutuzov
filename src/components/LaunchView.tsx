import { Check, ChevronDown, Loader2, Play, Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { LauncherConfig, SeasonInfo, ServerInfo } from "../types";
import { CapsuleFrostDecor, MiniSnowCap, PillFrostOverlay } from "./FrostDecor";

interface LaunchViewProps {
  config: LauncherConfig;
  servers: ServerInfo[];
  selectedServer: ServerInfo | null;
  season: SeasonInfo | null;
  showSeasonOnHome: boolean;
  gtaRunning: boolean;
  launching: boolean;
  savedMenuOpen: boolean;
  subbar: ReactNode;
  onNicknameChange: (nick: string) => void;
  onNicknameCommit: () => void;
  onOpenServersTab: () => void;
  onToggleSavedMenu: () => void;
  onAddSavedLogin: () => void;
  onLaunch: () => void;
}

function formatServerNum(num: number): string {
  return num < 10 ? `0${num}` : String(num);
}

export function seasonAccentColor(seasonId: number | null): string {
  switch (seasonId) {
    case 0:
      return "#a8b4c4";
    case 1:
      return "#f87171";
    case 2:
      return "#38bdf8";
    case 3:
      return "#4ade80";
    case 4:
      return "#fbbf24";
    default:
      return "#94a3b8";
  }
}

export function LaunchView({
  config,
  servers,
  selectedServer,
  season,
  showSeasonOnHome,
  gtaRunning,
  launching,
  savedMenuOpen,
  subbar,
  onNicknameChange,
  onNicknameCommit,
  onOpenServersTab,
  onToggleSavedMenu,
  onAddSavedLogin,
  onLaunch,
}: LaunchViewProps) {
  const srvNum = selectedServer ? formatServerNum(selectedServer.number) : "01";
  const srvName = selectedServer ? selectedServer.name : "Phoenix";
  const onlineText = selectedServer
    ? `${selectedServer.online} / ${selectedServer.maxPlayers} ОНЛАЙН`
    : "ОЖИДАНИЕ ДАННЫХ API";

  const winter = config.appearance.winterMode;

  const findServerLabel = (num: number) => {
    const match = servers.find((s) => s.number === num);
    if (!match) return `#${formatServerNum(num)}`;
    return match.isViceCity ? "VC · Vice City" : `${formatServerNum(match.number)} · ${match.name}`;
  };

  const activeSavedMatch = config.savedLogins.find(
    (entry) =>
      entry.serverNumber === config.selectedServer &&
      entry.nickname.toLowerCase() === config.nickname.trim().toLowerCase(),
  );

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        minHeight: 0,
      }}
    >
      <section className="hero-area">
        <div className={`hero-badge tabular ${winter ? "frosted" : ""}`}>
          <MiniSnowCap active={winter} variant="badge" />
          <PillFrostOverlay active={winter} />
          <span className="status-dot" style={{ position: "relative", zIndex: 2 }} />
          <span style={{ position: "relative", zIndex: 2 }}>
            СЕРВЕР {srvNum} · {onlineText}
          </span>
        </div>

        <h1 className="hero-title">{srvName}</h1>

        {showSeasonOnHome && season && season.seasonId !== null && (
          <div className={`hero-season-pill ${winter ? "frosted" : ""}`}>
            <span
              className="season-dot"
              style={{ background: seasonAccentColor(season.seasonId) }}
            />
            <span className="hero-season-label">Сезон ловли:</span>
            <strong style={{ color: seasonAccentColor(season.seasonId) }}>{season.label}</strong>
          </div>
        )}
      </section>

      <div className="bottom-zone">
        {subbar}
        <div className={`capsule-dock ${winter ? "frosted" : ""}`}>
          <CapsuleFrostDecor active={winter} />

          <div className="play-btn-wrap">
            <MiniSnowCap active={winter} variant="button" />
            <button
              type="button"
              className={`play-btn ${gtaRunning ? "running" : ""} ${winter ? "frosted" : ""}`}
              disabled={launching}
              onClick={onLaunch}
            >
              {launching ? (
                <>
                  <Loader2 size={15} className="spin" />
                  <span>Запуск...</span>
                </>
              ) : gtaRunning ? (
                <>
                  <Check size={15} strokeWidth={2.5} />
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

          <div className="dock-cell">
            <div className="dock-field-label">Никнейм</div>
            <div className="dock-input-wrap">
              <input
                type="text"
                className="dock-input"
                maxLength={20}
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
          </div>

          <div className="dock-cell">
            <div className="dock-field-label">Сервер</div>
            <button type="button" className="dock-select-btn" onClick={onOpenServersTab}>
              <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {srvNum} · {srvName}
              </span>
              <span
                className="tabular"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 11.5,
                  color: "var(--text-muted)",
                  flexShrink: 0,
                }}
              >
                {selectedServer ? selectedServer.online : "—"}
                <ChevronDown size={13} />
              </span>
            </button>
          </div>

          <div className="dock-cell saved-logins-box">
            <div className="dock-field-label">Избранные</div>
            <div className="saved-row">
              <button
                type="button"
                className={`dock-select-btn ${savedMenuOpen ? "open" : ""}`}
                style={{ flex: 1, minWidth: 0 }}
                onClick={onToggleSavedMenu}
              >
                <span
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    color:
                      config.savedLogins.length === 0 ? "var(--text-muted)" : "var(--text-primary)",
                    fontSize: 13,
                  }}
                >
                  {activeSavedMatch
                    ? `${activeSavedMatch.nickname} · ${findServerLabel(activeSavedMatch.serverNumber)}`
                    : config.savedLogins.length > 0
                      ? `Выбрать вход (${config.savedLogins.length})`
                      : "Нет избранных"}
                </span>
                <ChevronDown
                  size={13}
                  style={{
                    color: "var(--text-muted)",
                    flexShrink: 0,
                    transform: savedMenuOpen ? "rotate(180deg)" : "none",
                    transition: "transform 160ms ease",
                  }}
                />
              </button>

              <button
                type="button"
                className={`saved-add-btn ${winter ? "frosted" : ""}`}
                title="Сохранить текущий ник и сервер в избранные"
                aria-label="Добавить текущий вход в избранные"
                onClick={onAddSavedLogin}
              >
                <Plus size={15} strokeWidth={2.2} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
