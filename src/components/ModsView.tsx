import { FolderOpen, Package, RefreshCw } from "lucide-react";
import type { MoonScriptsOverview } from "../types";

interface ModsViewProps {
  overview: MoonScriptsOverview | null;
  loading: boolean;
  onRefresh: () => void;
  onToggleScript: (fileName: string, enable: boolean) => void;
  onOpenMoonloaderFolder: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export function ModsView({
  overview,
  loading,
  onRefresh,
  onToggleScript,
  onOpenMoonloaderFolder,
}: ModsViewProps) {
  const scripts = overview?.scripts ?? [];
  const activeCount = scripts.filter((s) => s.enabled).length;

  return (
    <section className="panel-surface">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Скрипты MoonLoader</h2>
          <p className="panel-subtitle tabular">
            {overview?.moonloaderFound
              ? `Активно ${activeCount} из ${scripts.length} · ${overview.moonloaderPath}`
              : "Папка moonloader не найдена — проверьте путь к игре в Настройках"}
          </p>
        </div>

        <div className="filter-group">
          {overview?.moonloaderFound && (
            <button type="button" className="btn-ghost" onClick={onOpenMoonloaderFolder}>
              <FolderOpen size={13} />
              <span>Открыть папку</span>
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={onRefresh} disabled={loading}>
            <RefreshCw size={13} />
            <span>Обновить</span>
          </button>
        </div>
      </div>

      <div className="scroll-body">
        {!overview?.moonloaderFound ? (
          <div className="empty-state">
            <Package size={28} style={{ color: "var(--text-muted)" }} />
            <span>
              Папка <code className="mono">moonloader</code> не обнаружена в текущей папке игры.
            </span>
          </div>
        ) : scripts.length === 0 ? (
          <div className="empty-state">
            <Package size={28} style={{ color: "var(--text-muted)" }} />
            <span>В папке moonloader пока нет .lua или .luac скриптов.</span>
          </div>
        ) : (
          <div className="mods-list">
            {scripts.map((script) => (
              <div key={script.fileName} className={`mod-row ${script.enabled ? "" : "disabled"}`}>
                <div className="mod-meta">
                  <span className="ext-pill">{script.compiled ? "LUAC" : "LUA"}</span>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {script.displayName}
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {script.fileName} · {formatSize(script.sizeBytes)}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                    {script.enabled ? "Включён" : "Отключён"}
                  </span>
                  <button
                    type="button"
                    className={`switch-btn ${script.enabled ? "on" : ""}`}
                    aria-label={`Переключить ${script.displayName}`}
                    onClick={() => onToggleScript(script.fileName, !script.enabled)}
                  >
                    <span className="switch-knob" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
