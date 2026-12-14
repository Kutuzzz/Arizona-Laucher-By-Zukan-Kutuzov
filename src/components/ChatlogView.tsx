import { FileText, FolderOpen, Globe, Loader2, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { listChatlogFiles, openChatlogFolder, readChatlogFile, searchAllChatlogs } from "../api";
import type { ChatlogContent, ChatlogFileInfo, ChatlogSearchHit } from "../types";
import { PanelFrostDecor } from "./FrostDecor";

interface ChatlogViewProps {
  winterMode: boolean;
  onNotify: (msg: string, isError?: boolean) => void;
}

type CategoryFilter = "all" | "connections" | "money" | "vip";

interface ColorSpan {
  offset: number;
  color: string | null;
  text: string;
}

function parseSampColorSpans(raw: string): ColorSpan[] {
  const spans: ColorSpan[] = [];
  const regex = /\{([0-9A-Fa-f]{6})\}/g;
  let lastIndex = 0;
  let currentColor: string | null = null;
  let match = regex.exec(raw);

  while (match !== null) {
    if (match.index > lastIndex) {
      spans.push({
        offset: lastIndex,
        color: currentColor,
        text: raw.slice(lastIndex, match.index),
      });
    }
    const hex = match[1];
    // Avoid near-black SAMP tags becoming invisible on dark glass
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    currentColor = lum < 55 ? "#cbd5e1" : `#${hex}`;
    lastIndex = regex.lastIndex;
    match = regex.exec(raw);
  }
  if (lastIndex < raw.length) {
    spans.push({ offset: lastIndex, color: currentColor, text: raw.slice(lastIndex) });
  }
  return spans;
}

function formatSize(bytes: number): string {
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} МБ`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${bytes} Б`;
}

export function ChatlogView({ winterMode, onNotify }: ChatlogViewProps) {
  const [files, setFiles] = useState<ChatlogFileInfo[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>("");
  const [content, setContent] = useState<ChatlogContent | null>(null);
  const [globalHits, setGlobalHits] = useState<ChatlogSearchHit[] | null>(null);
  const [query, setQuery] = useState("");
  const [globalSearch, setGlobalSearch] = useState(false);
  const [filter, setFilter] = useState<CategoryFilter>("all");
  const [loadingList, setLoadingList] = useState(false);
  const [loadingBody, setLoadingBody] = useState(false);

  const refreshList = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await listChatlogFiles();
      setFiles(list);
      setSelectedFile((prev) =>
        prev && list.some((f) => f.filename === prev) ? prev : (list[0]?.filename ?? ""),
      );
    } catch (err) {
      onNotify(String(err), true);
    } finally {
      setLoadingList(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void refreshList();
  }, [refreshList]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (globalSearch && query.trim().length >= 2) {
        setLoadingBody(true);
        void searchAllChatlogs(query.trim())
          .then((hits) => {
            if (!cancelled) {
              setGlobalHits(hits);
              setContent(null);
            }
          })
          .catch((err) => {
            if (!cancelled) onNotify(String(err), true);
          })
          .finally(() => {
            if (!cancelled) setLoadingBody(false);
          });
        return;
      }

      setGlobalHits(null);
      if (!selectedFile) {
        setContent(null);
        return;
      }

      setLoadingBody(true);
      void readChatlogFile(selectedFile, query.trim(), filter)
        .then((res) => {
          if (!cancelled) setContent(res);
        })
        .catch((err) => {
          if (!cancelled) onNotify(String(err), true);
        })
        .finally(() => {
          if (!cancelled) setLoadingBody(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [selectedFile, query, filter, globalSearch, onNotify]);

  const copyLine = (clean: string) => {
    void navigator.clipboard
      .writeText(clean)
      .then(() => onNotify("Строка чатлога скопирована"))
      .catch(() => {});
  };

  return (
    <section className={`panel-surface ${winterMode ? "frosted" : ""}`}>
      <PanelFrostDecor active={winterMode} variant="panel" />

      <div className="panel-header">
        <div>
          <h2 className="panel-title">Умный чатлог</h2>
          <p className="panel-subtitle">
            Поиск по сессиям Arizona RP · клик по строке копирует её без цветовых тегов
          </p>
        </div>

        <div className="filter-group">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => void openChatlogFolder().catch((err) => onNotify(String(err), true))}
          >
            <FolderOpen size={13} />
            <span>Папка чатлогов</span>
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={loadingList}
            onClick={() => void refreshList()}
          >
            <RefreshCw size={13} className={loadingList ? "spin" : ""} />
            <span>Обновить</span>
          </button>
        </div>
      </div>

      <div className="chatlog-layout">
        <div className="chatlog-sidebar scroll-body">
          {files.length === 0 ? (
            <div className="empty-state" style={{ padding: 18 }}>
              <FileText size={22} style={{ color: "var(--text-muted)" }} />
              <span>Файлы чатлога пока не найдены.</span>
            </div>
          ) : (
            files.map((f) => {
              const active = !globalSearch && selectedFile === f.filename;
              return (
                <button
                  key={f.filename}
                  type="button"
                  className={`chatlog-file-btn ${active ? "active" : ""}`}
                  onClick={() => {
                    setGlobalSearch(false);
                    setSelectedFile(f.filename);
                  }}
                >
                  <span className="chatlog-file-date tabular">{f.displayDate}</span>
                  <span className="chatlog-file-size tabular">{formatSize(f.sizeBytes)}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="chatlog-main">
          <div className="chatlog-toolbar">
            <div className="dock-input-wrap" style={{ flex: 1, height: 34 }}>
              <Search size={13} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
              <input
                type="text"
                className="dock-input"
                style={{ fontSize: 12.5 }}
                placeholder="Поиск по нику, фразе, сумме..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <button
              type="button"
              className={`btn-ghost ${globalSearch ? "active" : ""}`}
              title="Искать сразу по всем последним файлам чатлога"
              onClick={() => setGlobalSearch((v) => !v)}
            >
              <Globe size={13} />
              <span>По всем файлам</span>
            </button>
          </div>

          {!globalSearch && (
            <div className="filter-group">
              {(
                [
                  { id: "all", label: "Все строки" },
                  { id: "connections", label: "Подключения" },
                  { id: "money", label: "Деньги / Сделки" },
                  { id: "vip", label: "VIP / Объявления" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className={`btn-ghost ${filter === chip.id ? "active" : ""}`}
                  style={{ height: 28, fontSize: 11.5, padding: "0 10px" }}
                  onClick={() => setFilter(chip.id)}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}

          <div className="chatlog-lines scroll-body mono">
            {loadingBody ? (
              <div className="empty-state">
                <Loader2 size={22} className="spin" style={{ color: "var(--accent)" }} />
                <span>Чтение чатлога...</span>
              </div>
            ) : globalHits !== null ? (
              globalHits.length === 0 ? (
                <div className="empty-state">Совпадений по всем файлам не найдено.</div>
              ) : (
                globalHits.map((hit) => (
                  <button
                    key={`${hit.filename}-${hit.lineNumber}`}
                    type="button"
                    className="chatlog-line-btn"
                    onClick={() => copyLine(hit.clean)}
                  >
                    <span className="chatlog-hit-tag tabular">{hit.displayDate}</span>
                    <span className="chatlog-line-text">
                      {parseSampColorSpans(hit.raw).map((seg) => (
                        <span
                          key={`${hit.lineNumber}-${seg.offset}`}
                          style={seg.color ? { color: seg.color } : undefined}
                        >
                          {seg.text}
                        </span>
                      ))}
                    </span>
                  </button>
                ))
              )
            ) : content && content.lines.length > 0 ? (
              content.lines.map((line) => (
                <button
                  key={line.lineNumber}
                  type="button"
                  className="chatlog-line-btn"
                  onClick={() => copyLine(line.clean)}
                >
                  <span className="chatlog-line-text">
                    {parseSampColorSpans(line.raw).map((seg) => (
                      <span
                        key={`${line.lineNumber}-${seg.offset}`}
                        style={seg.color ? { color: seg.color } : undefined}
                      >
                        {seg.text}
                      </span>
                    ))}
                  </span>
                </button>
              ))
            ) : (
              <div className="empty-state">
                {globalSearch
                  ? "Введите минимум 2 символа для поиска по всем чатлогам."
                  : "Нет строк, подходящих под текущий фильтр."}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
