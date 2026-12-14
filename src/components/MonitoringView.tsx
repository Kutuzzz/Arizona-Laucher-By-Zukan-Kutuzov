import { Building2, Copy, Gavel, Hash, Home, Loader2, Search, Store, User } from "lucide-react";
import { useState } from "react";
import { fetchSpecialProperties, searchMonitoring, searchPropertyById } from "../api";
import type {
  MonitoringSearchResult,
  MonPropItem,
  MonServerBlock,
  PropertyIdEntry,
  ServerInfo,
} from "../types";
import { PanelFrostDecor } from "./FrostDecor";

interface MonitoringViewProps {
  servers: ServerInfo[];
  defaultServerNumber: number;
  winterMode: boolean;
  onNotify: (msg: string, isError?: boolean) => void;
}

type MonMode = "search" | "byId" | "state" | "auction";

function formatMoney(n: number): string {
  return `${Math.floor(n).toLocaleString("ru-RU")}$`;
}

function formatTimeLeft(unixTs: number): string {
  if (!unixTs) return "неизвестно";
  const secs = unixTs - Math.floor(Date.now() / 1000);
  if (secs <= 0) return "завершён";
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  return `${h} ч ${m} мин`;
}

function padNum(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function MonitoringView({
  servers,
  defaultServerNumber,
  winterMode,
  onNotify,
}: MonitoringViewProps) {
  const realServers = servers.filter((s) => !s.isViceCity && s.number <= 33);
  const initialSrv =
    realServers.find((s) => s.number === defaultServerNumber)?.number ??
    realServers[0]?.number ??
    8;

  const [mode, setMode] = useState<MonMode>("search");
  const [serverNumber, setServerNumber] = useState<number>(initialSrv);
  const [propType, setPropType] = useState<"all" | "house" | "business">("all");
  const [criterion, setCriterion] = useState<"owner" | "range" | "count" | "all">("owner");
  const [nickname, setNickname] = useState("");
  const [allServers, setAllServers] = useState(false);
  const [rangeFrom, setRangeFrom] = useState(0);
  const [rangeTo, setRangeTo] = useState(100);
  const [countTarget, setCountTarget] = useState(2);
  const [countUseRange, setCountUseRange] = useState(false);
  const [countRangeFrom, setCountRangeFrom] = useState(0);
  const [countRangeTo, setCountRangeTo] = useState(500);
  const [countExact, setCountExact] = useState(false);

  const [idType, setIdType] = useState<"house" | "business">("house");
  const [propIdText, setPropIdText] = useState("");
  const [idAllServers, setIdAllServers] = useState(false);

  const [loading, setLoading] = useState(false);
  const [searchRes, setSearchRes] = useState<MonitoringSearchResult | null>(null);
  const [specialRes, setSpecialRes] = useState<MonServerBlock[] | null>(null);
  const [idRes, setIdRes] = useState<PropertyIdEntry[] | null>(null);
  const [errMsg, setErrMsg] = useState("");

  const copyText = (text: string, label: string) => {
    void navigator.clipboard
      .writeText(text)
      .then(() => onNotify(`Скопировано: ${label}`))
      .catch(() => onNotify("Не удалось скопировать в буфер обмена", true));
  };

  const runSearch = async () => {
    setLoading(true);
    setErrMsg("");
    setSpecialRes(null);
    setIdRes(null);
    try {
      const res = await searchMonitoring({
        serverNumber,
        propType,
        criterion,
        nickname: nickname.trim(),
        allServers: criterion === "owner" && allServers,
        rangeFrom,
        rangeTo,
        countTarget,
        countUseRange,
        countRangeFrom,
        countRangeTo,
        countExact,
      });
      setSearchRes(res);
      const empty =
        res.houses.length === 0 &&
        res.businesses.length === 0 &&
        res.groupedHouses.length === 0 &&
        res.groupedBusinesses.length === 0 &&
        res.serverBlocks.length === 0;
      if (empty) {
        setErrMsg("Ничего не найдено по заданным параметрам.");
      }
    } catch (err) {
      setErrMsg(String(err));
      setSearchRes(null);
    } finally {
      setLoading(false);
    }
  };

  const runSpecial = async (kind: "state" | "auction") => {
    setMode(kind);
    setLoading(true);
    setErrMsg("");
    setSearchRes(null);
    setIdRes(null);
    try {
      const res = await fetchSpecialProperties(kind);
      setSpecialRes(res);
      if (res.length === 0) {
        setErrMsg(
          kind === "auction" ? "Имущества на аукционе не найдено." : "Имущества в госе не найдено.",
        );
      }
    } catch (err) {
      setErrMsg(String(err));
      setSpecialRes(null);
    } finally {
      setLoading(false);
    }
  };

  const runIdSearch = async () => {
    const num = Number.parseInt(propIdText.replace(/[^\d]/g, ""), 10);
    if (Number.isNaN(num)) {
      setErrMsg("Введите числовой ID имущества.");
      return;
    }
    setLoading(true);
    setErrMsg("");
    setSearchRes(null);
    setSpecialRes(null);
    try {
      const res = await searchPropertyById({
        propType: idType,
        propId: num,
        serverNumber,
        allServers: idAllServers,
      });
      setIdRes(res);
      if (res.length === 0) {
        setErrMsg("Имущество не найдено или не отображается на карте Arizona RP.");
      }
    } catch (err) {
      setErrMsg(String(err));
      setIdRes(null);
    } finally {
      setLoading(false);
    }
  };

  const copyAllResults = () => {
    const lines: string[] = [];
    if (specialRes) {
      for (const blk of specialRes) {
        lines.push(`=== ${blk.serverLabel} ===`);
        for (const h of blk.houses) {
          lines.push(
            `Дом №${h.id}${h.name ? ` — ${h.name}` : ""}${mode === "auction" ? ` | Старт: ${formatMoney(h.auStartPrice)} | Мин: ${formatMoney(h.auMinBet)} | Ост: ${formatTimeLeft(h.auTimeEnd)}` : ""}`,
          );
        }
        for (const b of blk.businesses) {
          lines.push(
            `Бизнес №${b.id}${b.name ? ` — ${b.name}` : ""}${mode === "auction" ? ` | Старт: ${formatMoney(b.auStartPrice)} | Мин: ${formatMoney(b.auMinBet)} | Ост: ${formatTimeLeft(b.auTimeEnd)}` : ""}`,
          );
        }
      }
    } else if (idRes) {
      for (const row of idRes) {
        const t = row.propType === "house" ? "Дом" : "Бизнес";
        const st =
          row.item.status === "state"
            ? "В госе"
            : row.item.status === "auction"
              ? "На аукционе"
              : row.item.owner;
        lines.push(
          `${t} №${row.item.id} | ${row.serverLabel} | ${st}${row.item.name ? ` | ${row.item.name}` : ""}`,
        );
      }
    } else if (searchRes) {
      if (searchRes.serverBlocks.length > 0) {
        for (const blk of searchRes.serverBlocks) {
          lines.push(`=== ${blk.serverLabel} ===`);
          for (const h of blk.houses) lines.push(`Дом №${h.id}${h.name ? ` — ${h.name}` : ""}`);
          for (const b of blk.businesses)
            lines.push(`Бизнес №${b.id}${b.name ? ` — ${b.name}` : ""}`);
        }
      } else if (searchRes.criterion === "count") {
        for (const g of searchRes.groupedHouses) {
          lines.push(`[Дома] ${g.owner}: ${g.items.map((x) => `№${x.id}`).join(", ")}`);
        }
        for (const g of searchRes.groupedBusinesses) {
          lines.push(`[Бизнесы] ${g.owner}: ${g.items.map((x) => `№${x.id}`).join(", ")}`);
        }
      } else {
        for (const h of searchRes.houses) {
          lines.push(`Дом №${h.id} | ${h.owner}${h.name ? ` — ${h.name}` : ""}`);
        }
        for (const b of searchRes.businesses) {
          lines.push(`Бизнес №${b.id} | ${b.owner}${b.name ? ` — ${b.name}` : ""}`);
        }
      }
    }
    if (lines.length > 0) {
      copyText(lines.join("\n"), `${lines.length} строк`);
    }
  };

  const renderPropRow = (
    item: MonPropItem,
    kind: "house" | "business",
    showOwner: boolean,
    showAuction: boolean,
  ) => (
    <div key={`${kind}-${item.apiId}-${item.owner}`} className="mon-row">
      <div className="mon-row-main">
        <span className={`mon-id-badge tabular ${kind}`}>
          {kind === "house" ? <Home size={11} /> : <Store size={11} />}
          <span>№ {item.id}</span>
        </span>
        {showOwner && item.owner && (
          <button
            type="button"
            className="mon-owner-btn"
            title="Нажмите, чтобы скопировать ник"
            onClick={() => copyText(item.owner, item.owner)}
          >
            {item.owner}
          </button>
        )}
        {item.name && <span className="mon-prop-name">— {item.name}</span>}
      </div>
      {showAuction && (
        <div className="mon-auction-meta tabular">
          <span>Старт: {formatMoney(item.auStartPrice)}</span>
          <span>Мин. ставка: {formatMoney(item.auMinBet)}</span>
          <span className="mon-time-left">Осталось: {formatTimeLeft(item.auTimeEnd)}</span>
        </div>
      )}
    </div>
  );

  const hasResults =
    (specialRes && specialRes.length > 0) ||
    (idRes && idRes.length > 0) ||
    (searchRes &&
      (searchRes.houses.length > 0 ||
        searchRes.businesses.length > 0 ||
        searchRes.groupedHouses.length > 0 ||
        searchRes.groupedBusinesses.length > 0 ||
        searchRes.serverBlocks.length > 0));

  return (
    <section className={`panel-surface ${winterMode ? "frosted" : ""}`}>
      <PanelFrostDecor active={winterMode} variant="panel" />

      <div className="panel-header">
        <div>
          <h2 className="panel-title">Мониторинг имущества</h2>
          <p className="panel-subtitle">Поиск домов, бизнесов, госов и аукционов Arizona RP</p>
        </div>

        <div className="filter-group">
          <button
            type="button"
            className={`btn-ghost ${mode === "search" ? "active" : ""}`}
            onClick={() => setMode("search")}
          >
            <Search size={13} />
            <span>Поиск</span>
          </button>
          <button
            type="button"
            className={`btn-ghost ${mode === "byId" ? "active" : ""}`}
            onClick={() => setMode("byId")}
          >
            <Hash size={13} />
            <span>По ID</span>
          </button>
          <button
            type="button"
            className={`btn-ghost ${mode === "state" ? "active" : ""}`}
            disabled={loading}
            onClick={() => void runSpecial("state")}
          >
            <Building2 size={13} />
            <span>В госе</span>
          </button>
          <button
            type="button"
            className={`btn-ghost ${mode === "auction" ? "active" : ""}`}
            disabled={loading}
            onClick={() => void runSpecial("auction")}
          >
            <Gavel size={13} />
            <span>Аукцион</span>
          </button>
        </div>
      </div>

      <div className="mon-layout">
        <div className="mon-controls scroll-body">
          {mode === "byId" ? (
            <div className="settings-section">
              <span className="section-heading">Поиск по ID имущества</span>

              <div className="mon-radio-row">
                <button
                  type="button"
                  className={`btn-ghost ${idType === "house" ? "active" : ""}`}
                  style={{ flex: 1, justifyContent: "center" }}
                  onClick={() => setIdType("house")}
                >
                  <Home size={13} />
                  <span>Дом</span>
                </button>
                <button
                  type="button"
                  className={`btn-ghost ${idType === "business" ? "active" : ""}`}
                  style={{ flex: 1, justifyContent: "center" }}
                  onClick={() => setIdType("business")}
                >
                  <Store size={13} />
                  <span>Бизнес</span>
                </button>
              </div>

              <div>
                <div className="dock-field-label">ID имущества</div>
                <div className="dock-input-wrap">
                  <input
                    type="text"
                    className="dock-input tabular"
                    placeholder="Например: 214"
                    value={propIdText}
                    onChange={(e) => setPropIdText(e.target.value.replace(/[^\d]/g, ""))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void runIdSearch();
                    }}
                  />
                </div>
              </div>

              <div className="toggle-row">
                <span>На всех 33 серверах</span>
                <button
                  type="button"
                  className={`switch-btn ${idAllServers ? "on" : ""}`}
                  onClick={() => setIdAllServers((v) => !v)}
                >
                  <span className="switch-knob" />
                </button>
              </div>

              {!idAllServers && (
                <div>
                  <div className="dock-field-label">Сервер</div>
                  <select
                    className="compact-select"
                    style={{ width: "100%" }}
                    value={serverNumber}
                    onChange={(e) => setServerNumber(Number(e.target.value))}
                  >
                    {realServers.map((s) => (
                      <option key={s.number} value={s.number}>
                        {padNum(s.number)} · {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                className="btn-accent-sm"
                style={{ justifyContent: "center", height: 38 }}
                disabled={loading}
                onClick={() => void runIdSearch()}
              >
                {loading ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
                <span>{loading ? "Загрузка..." : "Найти по ID"}</span>
              </button>
            </div>
          ) : (
            <div className="settings-section">
              <span className="section-heading">Параметры поиска</span>

              {!(criterion === "owner" && allServers) && (
                <div>
                  <div className="dock-field-label">Сервер</div>
                  <select
                    className="compact-select"
                    style={{ width: "100%" }}
                    value={serverNumber}
                    onChange={(e) => setServerNumber(Number(e.target.value))}
                  >
                    {realServers.map((s) => (
                      <option key={s.number} value={s.number}>
                        {padNum(s.number)} · {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div className="dock-field-label">Тип имущества</div>
                <div className="mon-radio-row">
                  {(
                    [
                      { id: "all", label: "Все" },
                      { id: "house", label: "Дома" },
                      { id: "business", label: "Бизнесы" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`btn-ghost ${propType === t.id ? "active" : ""}`}
                      style={{ flex: 1, justifyContent: "center" }}
                      onClick={() => setPropType(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="dock-field-label">Критерий</div>
                <div className="mon-crit-grid">
                  {(
                    [
                      { id: "owner", label: "По владельцу" },
                      { id: "range", label: "По промежутку" },
                      { id: "count", label: "По количеству" },
                      { id: "all", label: "Все объекты" },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`btn-ghost ${criterion === c.id ? "active" : ""}`}
                      style={{ justifyContent: "center" }}
                      onClick={() => setCriterion(c.id)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {criterion === "owner" && (
                <>
                  <div>
                    <div className="dock-field-label">Никнейм владельца</div>
                    <div className="dock-input-wrap">
                      <input
                        type="text"
                        className="dock-input"
                        placeholder="Name_Surname"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void runSearch();
                        }}
                      />
                    </div>
                  </div>
                  <div className="toggle-row">
                    <span>Искать на всех 33 серверах</span>
                    <button
                      type="button"
                      className={`switch-btn ${allServers ? "on" : ""}`}
                      onClick={() => setAllServers((v) => !v)}
                    >
                      <span className="switch-knob" />
                    </button>
                  </div>
                </>
              )}

              {criterion === "range" && (
                <div>
                  <div className="dock-field-label">Диапазон ID (от — до)</div>
                  <div className="mon-range-row">
                    <div className="dock-input-wrap" style={{ flex: 1 }}>
                      <input
                        type="number"
                        className="dock-input tabular"
                        value={rangeFrom}
                        onChange={(e) => setRangeFrom(Number(e.target.value))}
                      />
                    </div>
                    <span style={{ color: "var(--text-muted)" }}>—</span>
                    <div className="dock-input-wrap" style={{ flex: 1 }}>
                      <input
                        type="number"
                        className="dock-input tabular"
                        value={rangeTo}
                        onChange={(e) => setRangeTo(Number(e.target.value))}
                      />
                    </div>
                  </div>
                </div>
              )}

              {criterion === "count" && (
                <>
                  <div>
                    <div className="dock-field-label">Количество объектов у владельца</div>
                    <div className="dock-input-wrap">
                      <input
                        type="number"
                        min={1}
                        className="dock-input tabular"
                        value={countTarget}
                        onChange={(e) => setCountTarget(Math.max(1, Number(e.target.value)))}
                      />
                    </div>
                  </div>
                  <div className="toggle-row">
                    <span>Ограничить диапазон ID</span>
                    <button
                      type="button"
                      className={`switch-btn ${countUseRange ? "on" : ""}`}
                      onClick={() => setCountUseRange((v) => !v)}
                    >
                      <span className="switch-knob" />
                    </button>
                  </div>
                  {countUseRange && (
                    <>
                      <div className="mon-range-row">
                        <div className="dock-input-wrap" style={{ flex: 1 }}>
                          <input
                            type="number"
                            className="dock-input tabular"
                            value={countRangeFrom}
                            onChange={(e) => setCountRangeFrom(Number(e.target.value))}
                          />
                        </div>
                        <span style={{ color: "var(--text-muted)" }}>—</span>
                        <div className="dock-input-wrap" style={{ flex: 1 }}>
                          <input
                            type="number"
                            className="dock-input tabular"
                            value={countRangeTo}
                            onChange={(e) => setCountRangeTo(Number(e.target.value))}
                          />
                        </div>
                      </div>
                      <div className="toggle-row">
                        <span>Только ровно N всего на сервере</span>
                        <button
                          type="button"
                          className={`switch-btn ${countExact ? "on" : ""}`}
                          onClick={() => setCountExact((v) => !v)}
                        >
                          <span className="switch-knob" />
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}

              <button
                type="button"
                className="btn-accent-sm"
                style={{ justifyContent: "center", height: 38 }}
                disabled={loading}
                onClick={() => {
                  setMode("search");
                  void runSearch();
                }}
              >
                {loading ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
                <span>{loading ? "Загрузка карты..." : "Найти имущество"}</span>
              </button>
            </div>
          )}
        </div>

        <div className="mon-results-panel">
          <div className="mon-results-head">
            <span className="section-heading">
              {mode === "state"
                ? "Имущество в госе (все серверы)"
                : mode === "auction"
                  ? "Имущество на аукционе (все серверы)"
                  : mode === "byId"
                    ? "Результат поиска по ID"
                    : "Результаты мониторинга"}
            </span>

            {hasResults && (
              <button type="button" className="btn-ghost" onClick={copyAllResults}>
                <Copy size={13} />
                <span>Скопировать всё</span>
              </button>
            )}
          </div>

          <div className="scroll-body">
            {loading ? (
              <div className="empty-state">
                <Loader2 size={24} className="spin" style={{ color: "var(--accent)" }} />
                <span>Загружаем актуальные данные с карты Arizona RP...</span>
              </div>
            ) : errMsg ? (
              <div className="empty-state" style={{ color: "#fca5a5" }}>
                <span>{errMsg}</span>
              </div>
            ) : specialRes && specialRes.length > 0 ? (
              <div className="mon-result-stack">
                {specialRes.map((blk) => (
                  <div key={blk.serverNumber} className="mon-server-group">
                    <div className="mon-server-header">{blk.serverLabel}</div>
                    {blk.houses.map((h) => renderPropRow(h, "house", false, mode === "auction"))}
                    {blk.businesses.map((b) =>
                      renderPropRow(b, "business", false, mode === "auction"),
                    )}
                  </div>
                ))}
              </div>
            ) : idRes && idRes.length > 0 ? (
              <div className="mon-result-stack">
                {idRes.map((entry) => (
                  <div
                    key={`${entry.serverNumber}-${entry.item.apiId}`}
                    className="mon-server-group"
                  >
                    <div className="mon-server-header">{entry.serverLabel}</div>
                    <div className="mon-row">
                      <div className="mon-row-main">
                        <span
                          className={`mon-id-badge tabular ${entry.propType === "house" ? "house" : "business"}`}
                        >
                          {entry.propType === "house" ? <Home size={11} /> : <Store size={11} />}
                          <span>№ {entry.item.id}</span>
                        </span>
                        {entry.item.status === "state" ? (
                          <span className="mon-status-pill state">В госе</span>
                        ) : entry.item.status === "auction" ? (
                          <span className="mon-status-pill auction">На аукционе</span>
                        ) : (
                          <button
                            type="button"
                            className="mon-owner-btn"
                            onClick={() => copyText(entry.item.owner, entry.item.owner)}
                          >
                            {entry.item.owner}
                          </button>
                        )}
                        {entry.item.name && (
                          <span className="mon-prop-name">— {entry.item.name}</span>
                        )}
                      </div>
                      {entry.item.status === "auction" && (
                        <div className="mon-auction-meta tabular">
                          <span>Старт: {formatMoney(entry.item.auStartPrice)}</span>
                          <span>Мин. ставка: {formatMoney(entry.item.auMinBet)}</span>
                          <span className="mon-time-left">
                            Осталось: {formatTimeLeft(entry.item.auTimeEnd)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : searchRes && searchRes.serverBlocks.length > 0 ? (
              <div className="mon-result-stack">
                {searchRes.serverBlocks.map((blk) => (
                  <div key={blk.serverNumber} className="mon-server-group">
                    <div className="mon-server-header">{blk.serverLabel}</div>
                    {blk.houses.map((h) => renderPropRow(h, "house", false, false))}
                    {blk.businesses.map((b) => renderPropRow(b, "business", false, false))}
                  </div>
                ))}
              </div>
            ) : searchRes && searchRes.criterion === "count" ? (
              <div className="mon-result-stack">
                {searchRes.groupedHouses.length > 0 && (
                  <div className="mon-server-group">
                    <div className="mon-server-header">
                      Дома ({searchRes.groupedHouses.length} владельцев)
                    </div>
                    {searchRes.groupedHouses.map((grp) => (
                      <div key={`gh-${grp.owner}`} className="mon-owner-block">
                        <button
                          type="button"
                          className="mon-owner-btn"
                          onClick={() => copyText(grp.owner, grp.owner)}
                        >
                          <User size={12} />
                          <span>
                            {grp.owner} ({grp.items.length})
                          </span>
                        </button>
                        <div className="mon-owner-items">
                          {grp.items.map((h) => renderPropRow(h, "house", false, false))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {searchRes.groupedBusinesses.length > 0 && (
                  <div className="mon-server-group">
                    <div className="mon-server-header">
                      Бизнесы ({searchRes.groupedBusinesses.length} владельцев)
                    </div>
                    {searchRes.groupedBusinesses.map((grp) => (
                      <div key={`gb-${grp.owner}`} className="mon-owner-block">
                        <button
                          type="button"
                          className="mon-owner-btn"
                          onClick={() => copyText(grp.owner, grp.owner)}
                        >
                          <User size={12} />
                          <span>
                            {grp.owner} ({grp.items.length})
                          </span>
                        </button>
                        <div className="mon-owner-items">
                          {grp.items.map((b) => renderPropRow(b, "business", false, false))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : searchRes ? (
              <div className="mon-result-stack">
                {searchRes.houses.length > 0 && (
                  <div className="mon-server-group">
                    <div className="mon-server-header">Дома ({searchRes.houses.length})</div>
                    {searchRes.houses
                      .slice(0, 300)
                      .map((h) =>
                        renderPropRow(h, "house", searchRes.criterion !== "owner", false),
                      )}
                  </div>
                )}
                {searchRes.businesses.length > 0 && (
                  <div className="mon-server-group">
                    <div className="mon-server-header">Бизнесы ({searchRes.businesses.length})</div>
                    {searchRes.businesses
                      .slice(0, 300)
                      .map((b) =>
                        renderPropRow(b, "business", searchRes.criterion !== "owner", false),
                      )}
                  </div>
                )}
              </div>
            ) : (
              <div className="empty-state">
                <Search size={26} style={{ color: "var(--text-muted)" }} />
                <span>
                  Выберите параметры слева и нажмите «Найти имущество», либо откройте список «В
                  госе» / «Аукцион» по всем 33 серверам.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
