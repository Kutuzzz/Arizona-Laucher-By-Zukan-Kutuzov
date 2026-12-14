import { Check, Download, Loader2, Package, RefreshCw, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { ArizonaModItem, ModInstallProgress } from "../types";

interface ModsViewProps {
  mods: ArizonaModItem[];
  loading: boolean;
  busyModId: number | null;
  progress: ModInstallProgress | null;
  onRefresh: () => void;
  onInstallMod: (mod: ArizonaModItem) => void;
  onUninstallMod: (mod: ArizonaModItem) => void;
}

type ModFilter = "all" | "top" | "installed";

function formatDownloads(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

export function ModsView({
  mods,
  loading,
  busyModId,
  progress,
  onRefresh,
  onInstallMod,
  onUninstallMod,
}: ModsViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ModFilter>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mods.filter((m) => {
      if (filter === "top" && !m.isTopOfMonth) return false;
      if (filter === "installed" && !m.installed) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.author.toLowerCase().includes(q) ||
        m.shortDescription.toLowerCase().includes(q)
      );
    });
  }, [mods, query, filter]);

  return (
    <section className="panel-surface">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Моды Arizona RP</h2>
          <p className="panel-subtitle">
            Официальный каталог модов лаунчера Arizona RP с установкой в папку игры
          </p>
        </div>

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
            className={`btn-ghost ${filter === "top" ? "active" : ""}`}
            onClick={() => setFilter("top")}
          >
            Топ месяца
          </button>
          <button
            type="button"
            className={`btn-ghost ${filter === "installed" ? "active" : ""}`}
            onClick={() => setFilter("installed")}
          >
            Установленные
          </button>
          <button type="button" className="btn-ghost" onClick={onRefresh} disabled={loading}>
            <RefreshCw size={13} />
            <span>{loading ? "Загрузка..." : "Обновить"}</span>
          </button>
        </div>
      </div>

      <div className="toolbar-row">
        <div className="search-wrap">
          <Search size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
          <input
            type="text"
            className="search-input"
            placeholder="Поиск мода по названию или автору..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="scroll-body">
        {loading && mods.length === 0 ? (
          <div className="empty-state">
            <Loader2 size={24} className="spin" style={{ color: "var(--accent)" }} />
            <span>Загружаем каталог модов Arizona RP...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <Package size={26} style={{ color: "var(--text-muted)" }} />
            <span>
              {filter === "installed"
                ? "Установленных модов из каталога пока нет."
                : "Моды по заданному фильтру не найдены."}
            </span>
          </div>
        ) : (
          <div className="mods-grid">
            {filtered.map((mod) => {
              const isBusy = busyModId === mod.id;
              const modProg = isBusy && progress?.modId === mod.id ? progress : null;
              const pct =
                modProg && modProg.filesTotal > 0
                  ? Math.round((modProg.filesDone / modProg.filesTotal) * 100)
                  : 0;

              return (
                <article key={mod.id} className={`mod-card ${mod.installed ? "installed" : ""}`}>
                  <div className="mod-card-head">
                    <div className="mod-thumb">
                      {mod.imageUrl ? (
                        <img
                          src={mod.imageUrl}
                          alt=""
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <Package size={18} style={{ color: "var(--text-muted)" }} />
                      )}
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="mod-title-row">
                        <span className="mod-title">{mod.title}</span>
                        {mod.version && <span className="ext-pill">v{mod.version}</span>}
                      </div>
                      <div className="mod-author tabular">
                        {mod.author} · ↓ {formatDownloads(mod.totalDownloads)}
                      </div>
                    </div>
                  </div>

                  <p className="mod-desc">{mod.shortDescription || mod.description}</p>

                  {isBusy && modProg && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <div className="bar-track">
                        <div className="bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span
                        className="tabular"
                        style={{ fontSize: 11, color: "var(--text-muted)" }}
                      >
                        Загрузка файлов: {modProg.filesDone} / {modProg.filesTotal}
                      </span>
                    </div>
                  )}

                  <div className="mod-card-foot">
                    <span className="mod-status-label">
                      {mod.installed ? (
                        <>
                          <Check size={13} style={{ color: "var(--ok)" }} /> Установлен
                        </>
                      ) : mod.isTopOfMonth ? (
                        "Топ месяца"
                      ) : (
                        "Официальный каталог"
                      )}
                    </span>

                    {mod.installed ? (
                      <button
                        type="button"
                        className="btn-ghost"
                        disabled={busyModId !== null}
                        onClick={() => onUninstallMod(mod)}
                      >
                        {isBusy ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
                        <span>Удалить</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-accent-sm"
                        disabled={busyModId !== null}
                        onClick={() => onInstallMod(mod)}
                      >
                        {isBusy ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
                        <span>Установить</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
