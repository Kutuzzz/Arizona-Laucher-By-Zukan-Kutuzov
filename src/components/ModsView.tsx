import {
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { ArizonaModItem, ModInstallProgress } from "../types";
import { PanelFrostDecor } from "./FrostDecor";

interface ModsViewProps {
  mods: ArizonaModItem[];
  loading: boolean;
  busyModId: number | null;
  progress: ModInstallProgress | null;
  winterMode: boolean;
  onRefresh: () => void;
  onInstallMod: (mod: ArizonaModItem) => void;
  onUninstallMod: (mod: ArizonaModItem) => void;
}

type ModFilter = "all" | "installed";

function formatDownloads(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

export function ModsView({
  mods,
  loading,
  busyModId,
  progress,
  winterMode,
  onRefresh,
  onInstallMod,
  onUninstallMod,
}: ModsViewProps) {
  const [filter, setFilter] = useState<ModFilter>("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [failedImgIds, setFailedImgIds] = useState<Set<number>>(() => new Set());

  const filtered = useMemo(() => {
    if (filter === "installed") {
      return mods.filter((m) => m.installed);
    }
    return mods;
  }, [mods, filter]);

  return (
    <section className={`panel-surface ${winterMode ? "frosted" : ""}`}>
      <PanelFrostDecor active={winterMode} variant="panel" />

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

      <div className="scroll-body">
        {loading && mods.length === 0 ? (
          <div className="empty-state">
            <Loader2 size={24} className="spin" style={{ color: "var(--accent)" }} />
            <span>Загружаем актуальные данные</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <Package size={26} style={{ color: "var(--text-muted)" }} />
            <span>
              {filter === "installed"
                ? "Установленных модов из каталога пока нет."
                : "Каталог модов пуст."}
            </span>
          </div>
        ) : (
          <div className="mods-list">
            {filtered.map((mod) => {
              const isBusy = busyModId === mod.id;
              const isExpanded = expandedId === mod.id;
              const modProg = isBusy && progress?.modId === mod.id ? progress : null;
              const pct =
                modProg && modProg.filesTotal > 0
                  ? Math.round((modProg.filesDone / modProg.filesTotal) * 100)
                  : 0;
              const hasFullDesc =
                Boolean(mod.description) && mod.description.trim() !== mod.shortDescription.trim();

              return (
                <article
                  key={mod.id}
                  className={`mod-wide-card ${mod.installed ? "installed" : ""}`}
                >
                  <div className="mod-wide-media">
                    {mod.imageUrl && !failedImgIds.has(mod.id) ? (
                      <img
                        src={mod.imageUrl}
                        alt={mod.title}
                        loading="lazy"
                        onError={() => {
                          setFailedImgIds((prev) => {
                            if (prev.has(mod.id)) return prev;
                            const next = new Set(prev);
                            next.add(mod.id);
                            return next;
                          });
                        }}
                      />
                    ) : (
                      <div className="mod-wide-placeholder">
                        <Package size={36} strokeWidth={1.5} />
                        <span>{mod.title}</span>
                      </div>
                    )}
                  </div>

                  <div className="mod-wide-body">
                    <div className="mod-wide-top">
                      <div className="mod-title-row">
                        <h3 className="mod-wide-title">{mod.title}</h3>
                        {mod.version && <span className="ext-pill">v{mod.version}</span>}
                      </div>

                      <div className="mod-wide-meta-row">
                        <span className="mod-wide-author tabular">
                          <span className="mod-meta-label">АВТОР:</span> {mod.author}
                          <span className="mod-meta-sep">·</span>↓{" "}
                          {formatDownloads(mod.totalDownloads)}
                        </span>

                        {hasFullDesc && (
                          <button
                            type="button"
                            className="mod-details-btn"
                            onClick={() => setExpandedId(isExpanded ? null : mod.id)}
                          >
                            <span>{isExpanded ? "Свернуть" : "Подробнее"}</span>
                            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                        )}
                      </div>

                      <p className={`mod-wide-desc ${isExpanded ? "expanded" : ""}`}>
                        {isExpanded
                          ? mod.description || mod.shortDescription
                          : mod.shortDescription || mod.description}
                      </p>
                    </div>

                    {isBusy && modProg && (
                      <div className="mod-wide-progress">
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="tabular">
                          Загрузка файлов: {modProg.filesDone} / {modProg.filesTotal} ({pct}%)
                        </span>
                      </div>
                    )}

                    <div className="mod-wide-actions">
                      {mod.installed ? (
                        <>
                          <button
                            type="button"
                            className="btn-reinstall"
                            disabled={busyModId !== null}
                            onClick={() => onInstallMod(mod)}
                          >
                            {isBusy ? (
                              <Loader2 size={14} className="spin" />
                            ) : (
                              <RotateCcw size={14} />
                            )}
                            <span>Переустановить</span>
                          </button>
                          <button
                            type="button"
                            className="btn-danger-icon"
                            title="Удалить мод"
                            aria-label="Удалить мод"
                            disabled={busyModId !== null}
                            onClick={() => onUninstallMod(mod)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn-install-mod"
                          disabled={busyModId !== null}
                          onClick={() => onInstallMod(mod)}
                        >
                          {isBusy ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                          <span>Установить</span>
                        </button>
                      )}
                    </div>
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
