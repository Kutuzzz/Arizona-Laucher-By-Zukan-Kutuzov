import { Calculator, Copy, Home, Store } from "lucide-react";
import { useMemo, useState } from "react";
import { PanelFrostDecor } from "./FrostDecor";

interface TaxCalculatorViewProps {
  winterMode: boolean;
  onNotify: (msg: string, isError?: boolean) => void;
}

const WEEKDAYS_RU = [
  "Воскресенье",
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
];

const MONTHS_RU = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

function pluralDays(n: number): string {
  const m = n % 100;
  const r = n % 10;
  if (m >= 11 && m <= 19) return `${n} дней`;
  if (r === 1) return `${n} день`;
  if (r >= 2 && r <= 4) return `${n} дня`;
  return `${n} дней`;
}

function pluralHours(n: number): string {
  const m = n % 100;
  const r = n % 10;
  if (m >= 11 && m <= 19) return `${n} часов`;
  if (r === 1) return `${n} час`;
  if (r >= 2 && r <= 4) return `${n} часа`;
  return `${n} часов`;
}

function todayDateIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

type TaxCalcResult =
  | { ok: false; error: string }
  | {
      ok: true;
      mult: number;
      effectiveHourly: number;
      maxTax: number;
      totalHours: number;
      durationText: string;
      dateStr: string;
      timeStr: string;
      propLabel: string;
    };

export function TaxCalculatorView({ winterMode, onNotify }: TaxCalculatorViewProps) {
  const [propType, setPropType] = useState<"business" | "house">("business");
  const [hourlyTax, setHourlyTax] = useState<number>(1200);
  const [hasInsurance, setHasInsurance] = useState<boolean>(true);
  const [hasEmployment, setHasEmployment] = useState<boolean>(true);
  const [customThresholdEnabled, setCustomThresholdEnabled] = useState<boolean>(false);
  const [customThreshold, setCustomThreshold] = useState<number>(250000);
  const [calcMode, setCalcMode] = useState<"now" | "custom">("now");
  const [startDate, setStartDate] = useState<string>(todayDateIso);
  const [startHour, setStartHour] = useState<number>(() => new Date().getHours());

  const result: TaxCalcResult = useMemo(() => {
    if (!Number.isFinite(hourlyTax) || hourlyTax <= 0) {
      return { ok: false, error: "Налог в час должен быть больше 0." };
    }
    let mult = 1;
    if (propType === "business") {
      const noIns = !hasInsurance;
      const noEmp = !hasEmployment;
      if (noIns && noEmp) mult = 4;
      else if (noIns || noEmp) mult = 2;
    } else if (!hasInsurance) {
      mult = 2;
    }

    const effectiveHourly = hourlyTax * mult;
    const maxTax = customThresholdEnabled
      ? Math.max(1, customThreshold)
      : propType === "business"
        ? 250_000
        : 104_000;

    const hrs = maxTax / effectiveHourly;
    const totalHours = Math.floor(hrs);
    const days = Math.floor(hrs / 24);
    const remHours = Math.floor(hrs % 24);

    let baseMs = Date.now();
    if (calcMode === "custom") {
      const [yy, mm, dd] = startDate.split("-").map(Number);
      if (yy && mm && dd) {
        baseMs = new Date(yy, mm - 1, dd, Math.max(0, Math.min(23, startHour)), 0, 0).getTime();
      }
    }

    const endDate = new Date(baseMs + Math.floor(hrs * 3600) * 1000);
    const wday = WEEKDAYS_RU[endDate.getDay()] ?? "";
    const monthName = MONTHS_RU[endDate.getMonth()] ?? "";
    const dateStr = `${wday}, ${endDate.getDate()} ${monthName} ${endDate.getFullYear()}`;
    const timeStr = `${String(endDate.getHours()).padStart(2, "0")}:00`;

    const parts: string[] = [];
    if (days > 0) parts.push(pluralDays(days));
    if (remHours > 0 || days === 0) parts.push(pluralHours(remHours));
    const durationText = parts.join(" ");

    return {
      ok: true,
      mult,
      effectiveHourly,
      maxTax,
      totalHours,
      durationText,
      dateStr,
      timeStr,
      propLabel: propType === "business" ? "Бизнес" : "Дом",
    };
  }, [
    propType,
    hourlyTax,
    hasInsurance,
    hasEmployment,
    customThresholdEnabled,
    customThreshold,
    calcMode,
    startDate,
    startHour,
  ]);

  const handleCopy = () => {
    if (!result.ok) return;
    const text = [
      `Слетит через: ${result.durationText} (${result.totalHours} ч всего)`,
      `Дата: ${result.dateStr} | Время: ${result.timeStr}`,
      `Имущество: ${result.propLabel} | Налог: $${result.effectiveHourly}/ч${result.mult > 1 ? ` (x${result.mult})` : ""}`,
    ].join("\n");
    void navigator.clipboard
      .writeText(text)
      .then(() => onNotify("Расчёт налога скопирован в буфер обмена"))
      .catch(() => onNotify("Не удалось скопировать", true));
  };

  return (
    <section className={`panel-surface ${winterMode ? "frosted" : ""}`}>
      <PanelFrostDecor active={winterMode} variant="panel" />

      <div className="panel-header">
        <div>
          <h2 className="panel-title">Калькулятор налогов</h2>
          <p className="panel-subtitle">
            Расчёт времени до слёта дома или бизнеса по правилам Arizona RP
          </p>
        </div>
      </div>

      <div className="tax-layout scroll-body">
        <div className="settings-section">
          <span className="section-heading">Параметры имущества</span>

          <div className="mon-radio-row">
            <button
              type="button"
              className={`btn-ghost ${propType === "business" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center", height: 38 }}
              onClick={() => {
                setPropType("business");
                if (!customThresholdEnabled) setCustomThreshold(250_000);
              }}
            >
              <Store size={14} />
              <span>Бизнес ($250 000)</span>
            </button>
            <button
              type="button"
              className={`btn-ghost ${propType === "house" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center", height: 38 }}
              onClick={() => {
                setPropType("house");
                if (!customThresholdEnabled) setCustomThreshold(104_000);
              }}
            >
              <Home size={14} />
              <span>Дом ($104 000)</span>
            </button>
          </div>

          <div className="tax-input-grid">
            <div>
              <div className="dock-field-label">Налог за 1 час ($/ч)</div>
              <div className="dock-input-wrap">
                <input
                  type="number"
                  min={1}
                  className="dock-input tabular"
                  value={hourlyTax}
                  onChange={(e) => setHourlyTax(Number(e.target.value))}
                />
              </div>
            </div>

            {customThresholdEnabled && (
              <div>
                <div className="dock-field-label">Порог слёта ($)</div>
                <div className="dock-input-wrap">
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    className="dock-input tabular"
                    value={customThreshold}
                    onChange={(e) => setCustomThreshold(Number(e.target.value))}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="toggle-grid">
            <div className="toggle-row">
              <div>
                <div>Страховка</div>
                <div className="s2-stat-hint">Без страховки налог ×2</div>
              </div>
              <button
                type="button"
                className={`switch-btn ${hasInsurance ? "on" : ""}`}
                onClick={() => setHasInsurance((v) => !v)}
              >
                <span className="switch-knob" />
              </button>
            </div>

            {propType === "business" && (
              <div className="toggle-row">
                <div>
                  <div>Занятость</div>
                  <div className="s2-stat-hint">Без занятости ×2, без обоих ×4</div>
                </div>
                <button
                  type="button"
                  className={`switch-btn ${hasEmployment ? "on" : ""}`}
                  onClick={() => setHasEmployment((v) => !v)}
                >
                  <span className="switch-knob" />
                </button>
              </div>
            )}

            <div className="toggle-row">
              <div>
                <div>Изменить порог слёта</div>
                <div className="s2-stat-hint">Задать свою сумму вместо стандарта</div>
              </div>
              <button
                type="button"
                className={`switch-btn ${customThresholdEnabled ? "on" : ""}`}
                onClick={() => setCustomThresholdEnabled((v) => !v)}
              >
                <span className="switch-knob" />
              </button>
            </div>
          </div>

          <span className="section-heading" style={{ marginTop: 4 }}>
            Режим расчёта
          </span>
          <div className="mon-radio-row">
            <button
              type="button"
              className={`btn-ghost ${calcMode === "now" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center" }}
              onClick={() => setCalcMode("now")}
            >
              От текущего времени
            </button>
            <button
              type="button"
              className={`btn-ghost ${calcMode === "custom" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center" }}
              onClick={() => setCalcMode("custom")}
            >
              От определённой даты
            </button>
          </div>

          {calcMode === "custom" && (
            <div className="tax-input-grid">
              <div>
                <div className="dock-field-label">Дата начала</div>
                <div className="dock-input-wrap">
                  <input
                    type="date"
                    className="dock-input tabular"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <div className="dock-field-label">Час начала (0–23)</div>
                <div className="dock-input-wrap">
                  <input
                    type="number"
                    min={0}
                    max={23}
                    className="dock-input tabular"
                    value={startHour}
                    onChange={(e) =>
                      setStartHour(Math.max(0, Math.min(23, Number(e.target.value))))
                    }
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="tax-result-card">
          <div className="mon-results-head">
            <span className="section-heading">
              <Calculator size={12} style={{ marginRight: 6, verticalAlign: -1 }} />
              Итог расчёта
            </span>
            {result.ok && (
              <button type="button" className="btn-ghost" onClick={handleCopy}>
                <Copy size={13} />
                <span>Скопировать</span>
              </button>
            )}
          </div>

          {!result.ok ? (
            <div className="empty-state" style={{ color: "#fca5a5" }}>
              {result.error}
            </div>
          ) : (
            <div className="tax-result-grid tabular">
              <div className="tax-hero-stat">
                <div className="s2-stat-label">Слетит через</div>
                <div className="tax-hero-value">{result.durationText}</div>
                <div className="s2-stat-hint">{pluralHours(result.totalHours)} всего</div>
              </div>

              <div className="s2-stat-tile">
                <div className="s2-stat-label">Дата слёта</div>
                <div className="tax-sub-value">{result.dateStr}</div>
                <div className="s2-stat-hint">Около {result.timeStr} (по PayDay)</div>
              </div>

              <div className="s2-stat-tile">
                <div className="s2-stat-label">Итоговый налог</div>
                <div className="tax-sub-value">
                  ${result.effectiveHourly.toLocaleString("ru-RU")} / ч
                  {result.mult > 1 && <span className="tax-mult-pill">×{result.mult}</span>}
                </div>
                <div className="s2-stat-hint">
                  {result.propLabel} · порог ${result.maxTax.toLocaleString("ru-RU")}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
