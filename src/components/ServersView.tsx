import { Lock, RefreshCw, Search, Star } from "lucide-react";
import { useMemo, useState } from "react";
import type { ServerInfo } from "../types";

interface ServersViewProps {
  servers: ServerInfo[];
  selectedServerNumber: number;
  favoriteServers: number[];
  loading: boolean;
  onRefresh: () => void;
  onSelectServer: (num: number, goToLaunch?: boolean) => void;
  onToggleFavorite: (num: number) => void;
}

type FilterMode = "all" | "favorites" | "vc";

function padNum(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function ServersView({
  servers,
  selectedServerNumber,
  favoriteServers,
  loading,
  onRefresh,
  onSelectServer,
  onToggleFavorite,
}: ServersViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");

  const totalOnline = useMemo(() => servers.reduce((acc, s) => acc + s.online, 0), [servers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return servers.filter((s) => {
      if (filter === "favorites" && !favoriteServers.includes(s.number)) return false;
      if (filter === "vc" && !s.isViceCity) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        String(s.number).includes(q) ||
        padNum(s.number).includes(q)
      );
    });
  }, [servers, query, filter, favoriteServers]);

  return (
    <section className="panel-surface">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Серверы Arizona RP</h2>
          <p className="panel-subtitle tabular">
            Доступно серверов: {servers.length} · Суммарный онлайн:{" "}
            {totalOnline.toLocaleString("ru-RU")}
          </p>
        </div>

        <button type="button" className="btn-ghost" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={13} />
          <span>{loading ? "Обновление..." : "Обновить онлайн"}</span>
        </button>
      </div>

      <div className="toolbar-row">
        <div className="search-wrap">
          <Search size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
          <input
            type="text"
            className="search-input"
            placeholder="Поиск сервера по названию или номеру..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <button
            type="button"
            className={`btn-ghost ${filter === "all" ? "active" : ""}`}
            onClick={() => setFilter("all")}
          >
            Все ({servers.length})
          </button>
          <button
            type="button"
            className={`btn-ghost ${filter === "favorites" ? "active" : ""}`}
            onClick={() => setFilter("favorites")}
          >
            Избранное ({favoriteServers.length})
          </button>
          <button
            type="button"
            className={`btn-ghost ${filter === "vc" ? "active" : ""}`}
            onClick={() => setFilter("vc")}
          >
            Vice City
          </button>
        </div>
      </div>

      <div className="scroll-body">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <span>Серверы по вашему фильтру не найдены.</span>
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
                        <img
                          src={srv.iconUrl}
                          alt=""
                          className="server-icon"
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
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
