import { useMemo, useState } from "react";

const SKILLS = [
  { key: "listening", label: "Listening", color: "#3b82f6" },
  { key: "reading", label: "Reading", color: "#f59e0b" },
  { key: "writing", label: "Writing", color: "#a855f7" },
  { key: "speaking", label: "Speaking", color: "#10b981" },
];

const DAYS_IN_CYCLE = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

function normalizeKey(section = "") {
  const s = String(section).toLowerCase();
  if (s.includes("listen")) return "listening";
  if (s.includes("read")) return "reading";
  if (s.includes("writ")) return "writing";
  if (s.includes("speak")) return "speaking";
  return "writing";
}

function parseStartOfDayMs(rawDate) {
  if (!rawDate) return null;
  const str = String(rawDate).trim();
  const ymdMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]) - 1;
    const day = Number(ymdMatch[3]);
    return new Date(year, month, day, 0, 0, 0, 0).getTime();
  }
  const t = new Date(str).getTime();
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function buildCurvedPath(pts, tension = 0.78) {
  if (!Array.isArray(pts) || pts.length === 0) return "";
  if (pts.length === 1) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  }

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? i : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];

    const cp1x = p1.x + ((p2.x - p0.x) / 6) * (tension * 1.45);
    const cp1y = p1.y + ((p2.y - p0.y) / 6) * (tension * 1.45);
    const cp2x = p2.x - ((p3.x - p1.x) / 6) * (tension * 1.45);
    const cp2y = p2.y - ((p3.y - p1.y) / 6) * (tension * 1.45);

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export default function GrowthChart({ results = [] }) {
  const [selectedSkill, setSelectedSkill] = useState("all");

  const { cycleDays, cycleNumber, activeEntriesCount, cycleStartMs } = useMemo(() => {
    const emptyDays = Array.from({ length: DAYS_IN_CYCLE }, (_, idx) => ({
      dayNum: idx + 1,
      label: `${idx + 1}-kun`,
      listening: null,
      reading: null,
      writing: null,
      speaking: null,
      lastScore: null,
      hasData: false,
    }));

    if (!Array.isArray(results) || results.length === 0) {
      return {
        cycleDays: emptyDays,
        cycleNumber: 1,
        activeEntriesCount: 0,
        cycleStartMs: null,
      };
    }

    // Natijalar tarixi odatda eng yangisi birinchi bo'lib keladi — xronologik tartibga o'tkazamiz
    const chronological = [...results].reverse();
    const nowStartMs = new Date().setHours(0, 0, 0, 0);

    const parsedItems = chronological
      .map((item) => {
        const dayMs = parseStartOfDayMs(item?.date);
        if (dayMs === null) return null;
        return {
          ...item,
          dayMs,
          scoreNum: Math.max(0, Math.min(100, Math.round(Number(item?.score ?? 0)))),
          skillKey: normalizeKey(item?.section || item?.skill),
        };
      })
      .filter(Boolean);

    if (parsedItems.length === 0) {
      return {
        cycleDays: emptyDays,
        cycleNumber: 1,
        activeEntriesCount: 0,
        cycleStartMs: null,
      };
    }

    const firstDayMs = parsedItems[0].dayMs;

    // Har bir natija 1-sikldan boshlab qaysi kunga (1..7) va qaysi 7 kunlik siklga tushishini aniqlaymiz
    const enriched = parsedItems.map((entry) => {
      const offsetDays = Math.max(0, Math.floor((entry.dayMs - firstDayMs) / DAY_MS));
      const cycleIdx = Math.floor(offsetDays / DAYS_IN_CYCLE);
      const dayInCycle = (offsetDays % DAYS_IN_CYCLE) + 1; // 1 .. 7
      return {
        ...entry,
        offsetDays,
        cycleIdx,
        dayInCycle,
      };
    });

    // Agar hozirgi sana yangi 7 kunlik siklga o'tgan bo'lsa, sikl ham yangilanadi
    const currentOffsetFromStart = Math.max(0, Math.floor((nowStartMs - firstDayMs) / DAY_MS));
    const currentCalendarCycleIdx = Math.floor(currentOffsetFromStart / DAYS_IN_CYCLE);
    const latestEntryCycleIdx = enriched[enriched.length - 1].cycleIdx;
    const activeCycleIdx = Math.max(currentCalendarCycleIdx, latestEntryCycleIdx);

    const currentCycleStartMs = firstDayMs + activeCycleIdx * DAYS_IN_CYCLE * DAY_MS;
    const currentCycleItems = enriched.filter((e) => e.cycleIdx === activeCycleIdx);

    const days = Array.from({ length: DAYS_IN_CYCLE }, (_, idx) => {
      const dayNum = idx + 1;
      const dayItems = currentCycleItems.filter((e) => e.dayInCycle === dayNum);

      const row = {
        dayNum,
        label: `${dayNum}-kun`,
        listening: null,
        reading: null,
        writing: null,
        speaking: null,
        lastScore: null,
        hasData: dayItems.length > 0,
      };

      dayItems.forEach((it) => {
        row[it.skillKey] = it.scoreNum;
        row.lastScore = it.scoreNum;
      });

      return row;
    });

    return {
      cycleDays: days,
      cycleNumber: activeCycleIdx + 1,
      activeEntriesCount: currentCycleItems.length,
      cycleStartMs: currentCycleStartMs,
    };
  }, [results]);

  const width = 740;
  const height = 250;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const visibleSkills = useMemo(() => {
    if (selectedSkill === "all") return SKILLS;
    return SKILLS.filter((s) => s.key === selectedSkill);
  }, [selectedSkill]);

  const seriesList = useMemo(() => {
    return visibleSkills.map((skill) => {
      const pts = cycleDays
        .map((row, idx) => {
          const val = row[skill.key];
          if (typeof val !== "number") return null;
          const x = padLeft + (idx / (DAYS_IN_CYCLE - 1)) * plotW;
          const y = padTop + plotH - (val / 100) * plotH;
          return { x, y, val, label: row.label };
        })
        .filter(Boolean);

      const lineD = buildCurvedPath(pts, 0.78);
      const baseY = padTop + plotH;
      const areaD =
        pts.length >= 2
          ? `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY.toFixed(1)} L ${pts[0].x.toFixed(
              1
            )} ${baseY.toFixed(1)} Z`
          : "";

      return { ...skill, pts, lineD, areaD };
    });
  }, [cycleDays, visibleSkills, plotW, plotH]);

  const tableRows = useMemo(
    () => cycleDays.filter((r) => r.hasData),
    [cycleDays]
  );

  const cycleRangeText = useMemo(() => {
    if (!cycleStartMs) return "";
    const startStr = new Date(cycleStartMs).toISOString().slice(0, 10);
    const endStr = new Date(cycleStartMs + (DAYS_IN_CYCLE - 1) * DAY_MS)
      .toISOString()
      .slice(0, 10);
    return ` • ${startStr} → ${endStr}`;
  }, [cycleStartMs]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-slate-900 dark:text-slate-100 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold">
            O‘sish grafigi — {cycleNumber}-haftalik sikl (1-kun → 7-kun){cycleRangeText}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Y o‘qi: Ball (0%–100%) • X o‘qi: 1-kun dan 7-kungacha (har 7 kunda yangilanadi)
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedSkill("all")}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
              selectedSkill === "all"
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 border-slate-900 dark:border-slate-100"
                : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800"
            }`}
          >
            Barchasi
          </button>
          {SKILLS.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setSelectedSkill(s.key)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition ${
                selectedSkill === s.key
                  ? "bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-400 dark:border-slate-600"
                  : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {activeEntriesCount === 0 ? (
        <div className="h-44 flex items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-800/50 text-sm text-slate-500 dark:text-slate-400 text-center px-4">
          Hozirgi 7 kunlik siklda hali natija yo‘q. Mashq yoki imtihon ishlab natija olganingizda grafik shu kunga yoziladi.
        </div>
      ) : (
        <>
          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-60 min-w-[500px]">
              <defs>
                {SKILLS.map((s) => (
                  <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={s.color} stopOpacity="0.3" />
                    <stop offset="100%" stopColor={s.color} stopOpacity="0.0" />
                  </linearGradient>
                ))}
              </defs>

              {[0, 25, 50, 75, 100].map((tick) => {
                const y = padTop + plotH - (tick / 100) * plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#334155"
                      strokeOpacity="0.25"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[11px]"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {cycleDays.map((row, idx) => {
                const x = padLeft + (idx / (DAYS_IN_CYCLE - 1)) * plotW;
                return (
                  <text
                    key={row.label}
                    x={x}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-slate-400 text-[11px] font-medium"
                  >
                    {row.label}
                  </text>
                );
              })}

              {seriesList.map((serie) => (
                <g key={serie.key}>
                  {serie.areaD && (
                    <path d={serie.areaD} fill={`url(#grad-${serie.key})`} />
                  )}
                  {serie.lineD && (
                    <path
                      d={serie.lineD}
                      fill="none"
                      stroke={serie.color}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                  )}
                  {serie.pts.map((pt, i) => (
                    <g key={`${serie.key}-${i}`}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="5"
                        fill={serie.color}
                        stroke="#0f172a"
                        strokeWidth="2"
                      />
                      <text
                        x={pt.x}
                        y={pt.y - 10}
                        textAnchor="middle"
                        fill={serie.color}
                        className="text-[11px] font-bold"
                      >
                        {pt.val}%
                      </text>
                    </g>
                  ))}
                </g>
              ))}
            </svg>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-3">1-ustun: Ball</th>
                  <th className="py-2 px-3">2-ustun: Kun</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row) => (
                  <tr
                    key={row.label}
                    className="border-b border-slate-100 dark:border-slate-800/70 last:border-none"
                  >
                    <td className="py-2 px-3 font-semibold text-emerald-500">
                      {row.lastScore}%
                    </td>
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-200">
                      {row.label}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}