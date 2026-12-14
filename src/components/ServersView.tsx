import { Lock, RefreshCw, Star } from "lucide-react";
import { useMemo, useState } from "react";
import type { ServerInfo } from "../types";
import { PanelFrostDecor } from "./FrostDecor";

interface ServersViewProps {
  servers: ServerInfo[];
  selectedServerNumber: number;
  favoriteServers: number[];
  loading: boolean;
  winterMode: boolean;
  onRefresh: () => void;
  onSelectServer: (num: number, goToLaunch?: boolean) => void;
  onToggleFavorite: (num: number) => void;
}

type FilterMode = "all" | "favorites";

function padNum(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function ServersView({
  servers,
  selectedServerNumber,
  favoriteServers,
  loading,
  winterMode,
  onRefresh,
  onSelectServer,
  onToggleFavorite,
}: ServersViewProps) {
  const [filter, setFilter] = useState<FilterMode>("all");

  const filtered = useMemo(() => {
    if (filter === "favorites") {
      return servers.filter((s) => favoriteServers.includes(s.number));
    }
    return servers;
  }, [servers, filter, favoriteServers]);

  return (
    <section className={`panel-surface ${winterMode ? "frosted" : ""}`}>
      <PanelFrostDecor active={winterMode} variant="panel" />
      <div className="panel-header">
        <h2 className="panel-title">Серверы Arizona RP</h2>

        <div className="filter-group">
          <button
            type="button"
            className={`btn-ghost ${filter === "all" ? "active" : ""}`}
            onClick={() => setFilter("all")}
          >
            Все
          </button>
          <button
            type="button"
            className={`btn-ghost ${filter === "favorites" ? "active" : ""}`}
            onClick={() => setFilter("favorites")}
          >
            Избранное
          </button>
          <button type="button" className="btn-ghost" onClick={onRefresh} disabled={loading}>
            <RefreshCw size={13} />
            <span>{loading ? "Обновление..." : "Обновить онлайн"}</span>
          </button>
        </div>
      </div>

      <div className="scroll-body">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <span>
              {filter === "favorites"
                ? "Нет избранных серверов — нажмите на звёздочку на карточке нужного сервера."
                : "Список серверов пока пуст."}
            </span>
          </div>
        ) : (
          <div className="servers-grid">
            {filtered.map((srv) => {
              const selected = srv.number === selectedServerNumber;
              const isFav = favoriteServers.includes(srv.number);
              const pct = Math.min(
                100,
                Math.round((srv.online / Math.max(1, srv.maxPlayers)) * 100),
              );

              return (
                <div
                  key={`${srv.isViceCity ? "vc" : "az"}-${srv.number}`}
                  className={`server-card ${selected ? "selected" : ""}`}
                >
                  <div className="server-card-top">
                    <button
                      type="button"
                      className="server-id-wrap"
                      style={{
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        flex: 1,
                        padding: 0,
                      }}
                      onClick={() => onSelectServer(srv.number, false)}
                      onDoubleClick={() => onSelectServer(srv.number, true)}
                    >
                      {srv.iconUrl ? (
                        <span className="server-icon-circle">
                          <img
                            src={srv.iconUrl}
                            alt=""
                            className="server-icon"
                            loading="lazy"
                            onError={(e) => {
                              const parent = e.currentTarget.parentElement;
                              if (parent) parent.style.display = "none";
                            }}
                          />
                        </span>
                      ) : null}
                      <span className="server-num-badge">
                        {srv.isViceCity ? "VC" : `#${padNum(srv.number)}`}
                      </span>
                      <span className="server-name">{srv.name}</span>
                      {srv.password && (
                        <Lock size={12} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                      )}
                    </button>

                    <button
                      type="button"
                      className={`star-btn ${isFav ? "fav" : ""}`}
                      title={isFav ? "Убрать из избранного" : "Добавить в избранное"}
                      onClick={() => onToggleFavorite(srv.number)}
                    >
                      <Star size={14} fill={isFav ? "currentColor" : "none"} />
                    </button>
                  </div>

                  <button
                    type="button"
                    style={{
                      border: "none",
                      background: "transparent",
                      cursor: "pointer",
                      padding: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: 7,
                      width: "100%",
                    }}
                    onClick={() => onSelectServer(srv.number, false)}
                    onDoubleClick={() => onSelectServer(srv.number, true)}
                  >
                    <div
                      className="tabular"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        fontSize: 12,
                        color: "var(--text-secondary)",
                        width: "100%",
                      }}
                    >
                      <span>
                        <strong style={{ color: "var(--text-primary)" }}>{srv.online}</strong> /{" "}
                        {srv.maxPlayers}
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
