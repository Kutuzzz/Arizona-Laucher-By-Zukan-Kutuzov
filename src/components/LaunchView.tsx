import { ChevronDown, Loader2, Play, Plus, Settings } from "lucide-react";
import type { ReactNode } from "react";
import type { GamePhase, LauncherConfig, SeasonInfo, ServerInfo } from "../types";
import { CapsuleFrostDecor, MiniSnowCap } from "./FrostDecor";

interface LaunchViewProps {
  config: LauncherConfig;
  servers: ServerInfo[];
  selectedServer: ServerInfo | null;
  season: SeasonInfo | null;
  showSeasonOnHome: boolean;
  gamePhase: GamePhase;
  launching: boolean;
  savedMenuOpen: boolean;
  navDrawerOpen: boolean;
  favChips: ReactNode;
  navDrawer: ReactNode;
  savedPopover: ReactNode;
  onNicknameChange: (nick: string) => void;
  onNicknameCommit: () => void;
  onOpenServersTab: () => void;
  onToggleSavedMenu: () => void;
  onToggleNavDrawer: () => void;
  onAddSavedLogin: () => void;
  onLaunch: () => void;
}

function formatServerNum(num: number): string {
  return num < 10 ? `0${num}` : String(num);
}

export function LaunchView({
  config,
  servers,
  selectedServer,
  season,
  showSeasonOnHome,
  gamePhase,
  launching,
  savedMenuOpen,
  navDrawerOpen,
  favChips,
  navDrawer,
  savedPopover,
  onNicknameChange,
  onNicknameCommit,
  onOpenServersTab,
  onToggleSavedMenu,
  onToggleNavDrawer,
  onAddSavedLogin,
  onLaunch,
}: LaunchViewProps) {
  const srvNum = selectedServer ? formatServerNum(selectedServer.number) : "01";
  const srvName = selectedServer ? selectedServer.name : "Phoenix";

  const winter = config.appearance.winterMode;
  const playPhase: GamePhase = launching ? "starting" : gamePhase;
  const isBooting = playPhase === "starting" || playPhase === "connecting";

  const findServerLabel = (num: number) => {
    const match = servers.find((s) => s.number === num);
    if (!match) return `№${formatServerNum(num)}`;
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
        <h1 className="hero-title">{srvName}</h1>

        <div className="hero-meta-lines">
          <p className="hero-meta-line tabular">
            Онлайн:{" "}
            <strong>
              {selectedServer ? `${selectedServer.online} / ${selectedServer.maxPlayers}` : "—"}
            </strong>
          </p>
          {showSeasonOnHome && season && season.seasonId !== null && (
            <p className="hero-meta-line">
              Сезон ловли: <strong>{season.label}</strong>
            </p>
          )}
        </div>
      </section>

      <div className="bottom-zone">
        {favChips}
        <div className="capsule-anchor">
          {navDrawer}
          {savedPopover}
          <div className={`capsule-dock ${winter ? "frosted" : ""}`}>
            <CapsuleFrostDecor active={winter} />

            <div className="play-btn-wrap">
              <MiniSnowCap active={winter} variant="button" />
              <button
                type="button"
                className={`play-btn phase-${playPhase} ${winter ? "frosted" : ""}`}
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

            <div className="dock-cell">
              <div className="dock-field-label">Никнейм</div>
              <div className="dock-input-wrap">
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
            </div>

            <div className="dock-cell">
              <div className="dock-field-label">Сервер</div>
              <button type="button" className="dock-select-btn" onClick={onOpenServersTab}>
                <span className="dock-select-text">
                  {srvNum} · {srvName}
                </span>
                <ChevronDown
                  size={13}
                  style={{
                    color: "var(--text-muted)",
                    flexShrink: 0,
                  }}
                />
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
                    className="dock-select-text"
                    style={{
                      color:
                        config.savedLogins.length === 0
                          ? "var(--text-muted)"
                          : "var(--text-primary)",
                    }}
                  >
                    {activeSavedMatch
                      ? `${activeSavedMatch.nickname} · ${findServerLabel(activeSavedMatch.serverNumber)}`
                      : config.savedLogins.length > 0
                        ? "Выбрать вход"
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

                <button
                  type="button"
                  className={`nav-toggle-btn ${navDrawerOpen ? "open" : ""} ${winter ? "frosted" : ""}`}
                  title={navDrawerOpen ? "Скрыть панель разделов" : "Открыть панель разделов"}
                  aria-label="Панель разделов и зимний режим"
                  aria-expanded={navDrawerOpen}
                  onClick={onToggleNavDrawer}
                >
                  <Settings size={15} strokeWidth={2} className="nav-toggle-icon" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
