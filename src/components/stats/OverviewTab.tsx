import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Flame,
  Info,
  PieChart as PieChartIcon,
  Scale,
  Sparkles,
  Target,
} from "lucide-react";
import type {
  CoachInsight,
  PracticeCalendarData,
  PriorityComplianceData,
  SkillHealthPoint,
  TimeRepartitionData,
} from "../../lib/analytics.ts";
import { EChart, type CaromChartOption } from "../EChart.tsx";

interface OverviewTabProps {
  insights: CoachInsight[];
  calendar: PracticeCalendarData;
  priorityCompliance: PriorityComplianceData;
  timeRepartition: TimeRepartitionData;
  healthMatrix: SkillHealthPoint[];
  onInspectInsight: (insight: CoachInsight) => void;
  onSelectSkill?: (skillId: string) => void;
}

function formatDurationHm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function shortLabel(name: string, max = 16): string {
  const compact = name
    .replace(/^Rappels de /i, "Rappels ")
    .replace(/^Prises d'/i, "Prises ")
    .replace(/^Billes en /i, "")
    .replace(/^Technique /i, "Tech. ")
    .replace(/^Protocole /i, "Proto. ");
  return compact.length > max ? `${compact.slice(0, max - 1)}…` : compact;
}

const SEVERITY_STYLES = {
  alert: {
    wrap: "bg-rose-50 border-rose-200 text-rose-950",
    badge: "bg-rose-100 text-rose-700",
    Icon: AlertTriangle,
    iconCls: "text-rose-600",
  },
  warning: {
    wrap: "bg-amber-50 border-amber-200 text-amber-950",
    badge: "bg-amber-100 text-amber-800",
    Icon: Flame,
    iconCls: "text-amber-600",
  },
  positive: {
    wrap: "bg-emerald-50 border-emerald-200 text-emerald-950",
    badge: "bg-emerald-100 text-emerald-700",
    Icon: CheckCircle2,
    iconCls: "text-emerald-600",
  },
  info: {
    wrap: "bg-blue-50 border-blue-200 text-blue-950",
    badge: "bg-blue-100 text-blue-700",
    Icon: Info,
    iconCls: "text-blue-600",
  },
} as const;

export function OverviewTab({
  insights,
  calendar,
  priorityCompliance,
  timeRepartition,
  healthMatrix,
  onInspectInsight,
  onSelectSkill,
}: OverviewTabProps) {
  const [repartitionMode, setRepartitionMode] = useState<"weekly" | "donut">(
    "weekly"
  );

  // Chart 1: Practice Consistency Calendar Heatmap
  const calendarOption = useMemo<CaromChartOption>(() => {
    const heatData = calendar.cells.map((c) => [c.date, c.minutes]);
    const matchPoints = calendar.cells
      .filter((c) => c.matchCount > 0)
      .map((c) => [c.date, c.minutes]);
    const cellLookup = new Map(calendar.cells.map((c) => [c.date, c]));
    const maxVal = Math.max(30, calendar.maxMinutes);

    return {
      tooltip: {
        confine: true,
        formatter: (params: unknown) => {
          const val = (params as { value?: [string, number] })?.value;
          if (!val) return "";
          const c = cellLookup.get(val[0]);
          if (!c) return "";
          const lines = [`<strong>${c.date}</strong>`];
          lines.push(
            c.sessionCount > 0
              ? `Practice: <b>${c.minutes} min</b> (${c.sessionCount} ses.)`
              : `Practice: 0 min`
          );
          if (c.matchCount > 0) {
            lines.push(`Matches: <b>${c.matchCount}</b>`);
          }
          return lines.join("<br/>");
        },
      },
      visualMap: {
        show: false,
        min: 0,
        max: maxVal,
        inRange: {
          color: ["#F1F5F9", "#BFDBFE", "#60A5FA", "#2563EB", "#1E3A8A"],
        },
      },
      calendar: {
        top: 22,
        left: 24,
        right: 8,
        bottom: 6,
        range: [calendar.startDate, calendar.endDate],
        cellSize: ["auto", 15],
        splitLine: { show: false },
        itemStyle: {
          borderWidth: 2,
          borderColor: "#FFFFFF",
          borderRadius: 3,
        },
        yearLabel: { show: false },
        monthLabel: {
          color: "#64748B",
          fontSize: 10,
          margin: 6,
        },
        dayLabel: {
          firstDay: 1,
          color: "#94A3B8",
          fontSize: 9,
          nameMap: ["S", "M", "T", "W", "T", "F", "S"],
        },
      },
      series: [
        {
          type: "heatmap",
          coordinateSystem: "calendar",
          data: heatData,
        },
        {
          name: "Match Day",
          type: "scatter",
          coordinateSystem: "calendar",
          symbolSize: 6,
          itemStyle: {
            color: "#F59E0B",
            borderColor: "#FFFFFF",
            borderWidth: 1.5,
          },
          data: matchPoints,
          z: 5,
        },
      ],
    };
  }, [calendar]);

  // Chart 2: Priority Compliance (Planned vs Actual %)
  const complianceOption = useMemo<CaromChartOption>(() => {
    // ECharts horizontal bar draws bottom-to-top, so reverse so biggest deficit is on top
    const ordered = priorityCompliance.items.slice().reverse();
    const maxPct = Math.max(
      25,
      ...ordered.flatMap((i) => [i.targetSharePct, i.actualSharePct])
    );

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        confine: true,
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const idx = (arr[0] as { dataIndex?: number })?.dataIndex ?? 0;
          const item = ordered[idx];
          if (!item) return "";
          const sign = item.deltaPct > 0 ? "+" : "";
          return [
            `<strong>${item.icon} ${item.skillName}</strong>`,
            `Priority Target: <b>${item.targetSharePct}%</b> (wt ${item.priority})`,
            `Actual Share: <b>${item.actualSharePct}%</b> (${formatDurationHm(item.actualMinutes)})`,
            `Gap: <b>${sign}${item.deltaPct}%</b>`,
          ].join("<br/>");
        },
      },
      legend: {
        top: 0,
        left: "center",
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { color: "#64748B", fontSize: 10 },
      },
      grid: {
        top: 28,
        right: 14,
        bottom: 20,
        left: 112,
      },
      xAxis: {
        type: "value",
        max: Math.ceil(maxPct / 10) * 10,
        splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
        axisLabel: { color: "#94A3B8", fontSize: 10, formatter: "{value}%" },
      },
      yAxis: {
        type: "category",
        data: ordered.map((i) => `${i.icon} ${shortLabel(i.skillName, 14)}`),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#334155", fontSize: 9.5, fontWeight: 600 },
      },
      series: [
        {
          name: "Priority Goal",
          type: "bar",
          barGap: "18%",
          barMaxWidth: 9,
          itemStyle: { color: "#CBD5E1", borderRadius: [0, 3, 3, 0] },
          data: ordered.map((i) => i.targetSharePct),
        },
        {
          name: "Actual Time",
          type: "bar",
          barMaxWidth: 9,
          itemStyle: { borderRadius: [0, 3, 3, 0] },
          data: ordered.map((i) => ({
            value: i.actualSharePct,
            itemStyle: {
              color:
                i.status === "under"
                  ? "#F43F5E"
                  : i.status === "over"
                    ? "#F59E0B"
                    : "#10B981",
            },
          })),
        },
      ],
    };
  }, [priorityCompliance]);

  // Chart 3A: Weekly Training Time Repartition (Stacked Bar)
  const weeklyRepartitionOption = useMemo<CaromChartOption>(() => {
    const xData = timeRepartition.weeks.map((w) => w.weekLabel);
    const topSlices = timeRepartition.slices.slice(0, 8);
    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        confine: true,
        formatter: (params: unknown) => {
          const arr = (Array.isArray(params) ? params : [params]) as Array<{
            seriesName?: string;
            value?: number;
            color?: string;
            axisValueLabel?: string;
          }>;
          const header = arr[0]?.axisValueLabel ?? "";
          const nonZero = arr.filter((p) => (p.value ?? 0) > 0);
          const total = nonZero.reduce((s, p) => s + (p.value ?? 0), 0);
          const lines = [
            `<strong>Week of ${header}</strong> · ${formatDurationHm(total)}`,
          ];
          for (const p of nonZero) {
            lines.push(
              `<span style="display:inline-block;width:8px;height:8px;border-radius:99px;background:${p.color};margin-right:5px"></span>${p.seriesName}: <b>${p.value}m</b>`
            );
          }
          return lines.join("<br/>");
        },
      },
      grid: { top: 14, right: 10, bottom: 26, left: 36 },
      xAxis: {
        type: "category",
        data: xData,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#94A3B8", fontSize: 9, interval: "auto" },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
        axisLabel: { color: "#94A3B8", fontSize: 10, formatter: "{value}m" },
      },
      series: topSlices.map((slice) => ({
        name: slice.skillName,
        type: "bar" as const,
        stack: "time",
        barMaxWidth: 22,
        itemStyle: { color: slice.color },
        data: timeRepartition.weeks.map(
          (w) => w.minutesBySkill[slice.skillId] ?? 0
        ),
      })),
    };
  }, [timeRepartition]);

  // Chart 3B: Total Share Donut
  const donutRepartitionOption = useMemo<CaromChartOption>(() => {
    return {
      tooltip: {
        trigger: "item",
        confine: true,
        formatter: (params: unknown) => {
          const p = params as {
            name?: string;
            value?: number;
            percent?: number;
          };
          return `<strong>${p.name}</strong><br/>${formatDurationHm(p.value ?? 0)} (<b>${p.percent}%</b>)`;
        },
      },
      series: [
        {
          name: "Training Share",
          type: "pie",
          radius: ["50%", "78%"],
          center: ["50%", "50%"],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 5,
            borderColor: "#FFFFFF",
            borderWidth: 2,
          },
          label: { show: false },
          data: timeRepartition.slices.map((s) => ({
            name: `${s.icon} ${s.skillName}`,
            value: s.minutes,
            itemStyle: { color: s.color },
          })),
        },
      ],
    };
  }, [timeRepartition]);

  // Chart 4: Skill Health Matrix (Weakness & Neglect Quadrant)
  const practicedHealth = useMemo(
    () => healthMatrix.filter((s) => s.masteryPct !== null),
    [healthMatrix]
  );

  const healthMatrixOption = useMemo<CaromChartOption>(() => {
    const maxPrio = Math.max(10, ...practicedHealth.map((s) => s.priority));
    const trendColor = (t: SkillHealthPoint["trend"]) =>
      t === "improving"
        ? "#10B981"
        : t === "declining"
          ? "#F43F5E"
          : "#3B82F6";

    return {
      tooltip: {
        confine: true,
        formatter: (params: unknown) => {
          const idx = (params as { dataIndex?: number })?.dataIndex ?? 0;
          const pt = practicedHealth[idx];
          if (!pt) return "";
          const quadLabel =
            pt.quadrant === "sharp"
              ? "Sharp & Mastered"
              : pt.quadrant === "rust_risk"
                ? "Rust Risk"
                : pt.quadrant === "bottleneck"
                  ? "Active Bottleneck"
                  : "Neglected Weakness";
          return [
            `<strong>${pt.icon} ${pt.skillName}</strong>`,
            `Status: <b>${quadLabel}</b>`,
            `Mastery: <b>${pt.masteryPct}%</b> · Last trained: <b>${pt.daysSinceLast}d ago</b>`,
            `Priority: ${pt.priority} · Sessions: ${pt.sessionCount}`,
          ].join("<br/>");
        },
      },
      grid: { top: 24, right: 16, bottom: 32, left: 40 },
      xAxis: {
        type: "value",
        name: "Days since trained",
        nameLocation: "middle",
        nameGap: 20,
        nameTextStyle: { color: "#64748B", fontSize: 10 },
        min: 0,
        max: 48,
        splitLine: { lineStyle: { color: "#F1F5F9" } },
        axisLabel: {
          color: "#94A3B8",
          fontSize: 10,
          formatter: (v: number) => (v >= 45 ? "45d+" : `${v}d`),
        },
      },
      yAxis: {
        type: "value",
        name: "Mastery %",
        nameTextStyle: { color: "#64748B", fontSize: 10 },
        min: 0,
        max: 105,
        splitLine: { lineStyle: { color: "#F1F5F9" } },
        axisLabel: { color: "#94A3B8", fontSize: 10, formatter: "{value}%" },
      },
      series: [
        {
          type: "scatter",
          data: practicedHealth.map((s) => ({
            value: [s.plotDays, s.masteryPct ?? 0],
            symbolSize: Math.round(16 + (s.priority / maxPrio) * 18),
            itemStyle: {
              color: trendColor(s.trend),
              opacity: 0.85,
              borderColor: "#FFFFFF",
              borderWidth: 2,
            },
            label: {
              show: true,
              formatter: s.icon,
              fontSize: 11,
              position: "inside",
            },
            skillId: s.skillId,
          })),
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "#CBD5E1", type: "dashed", width: 1.5 },
            label: { show: false },
            data: [{ xAxis: 14 }, { yAxis: 70 }],
          },
          markArea: {
            silent: true,
            label: {
              color: "#64748B",
              fontSize: 9,
              fontWeight: 600,
              distance: 5,
            },
            data: [
              [
                {
                  name: "Sharp",
                  xAxis: 0,
                  yAxis: 70,
                  label: { position: "insideBottomRight" },
                  itemStyle: { color: "rgba(16, 185, 129, 0.06)" },
                },
                { xAxis: 14, yAxis: 105 },
              ],
              [
                {
                  name: "Rust Risk",
                  xAxis: 14,
                  yAxis: 70,
                  label: { position: "insideTopRight" },
                  itemStyle: { color: "rgba(245, 158, 11, 0.07)" },
                },
                { xAxis: 48, yAxis: 105 },
              ],
              [
                {
                  name: "Bottleneck",
                  xAxis: 0,
                  yAxis: 0,
                  label: { position: "insideBottomLeft" },
                  itemStyle: { color: "rgba(244, 63, 94, 0.06)" },
                },
                { xAxis: 14, yAxis: 70 },
              ],
              [
                {
                  name: "Neglected",
                  xAxis: 14,
                  yAxis: 0,
                  label: { position: "insideBottomRight" },
                  itemStyle: { color: "rgba(100, 116, 139, 0.08)" },
                },
                { xAxis: 48, yAxis: 70 },
              ],
            ],
          },
        },
      ],
    };
  }, [practicedHealth]);

  const complianceHeight = Math.max(
    180,
    priorityCompliance.items.length * 32 + 48
  );

  return (
    <div className="space-y-5 pb-8">
      {/* 0. Coach Insights Feed */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            Coach Diagnostics
          </h2>
          <span className="text-[11px] text-slate-400">
            Tap any alert to inspect
          </span>
        </div>

        {insights.length > 0 ? (
          <div className="space-y-2">
            {insights.map((ins) => {
              const st = SEVERITY_STYLES[ins.severity];
              const Icon = st.Icon;
              return (
                <button
                  key={ins.id}
                  type="button"
                  onClick={() => onInspectInsight(ins)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition active:scale-[0.99] flex items-start gap-3 ${st.wrap}`}
                >
                  <Icon
                    className={`w-4 h-4 flex-shrink-0 mt-0.5 ${st.iconCls}`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md ${st.badge}`}
                      >
                        {ins.category}
                      </span>
                      <span className="text-xs font-bold leading-snug">
                        {ins.title}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-85 mt-1 leading-relaxed">
                      {ins.detail}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 opacity-50 flex-shrink-0 mt-1" />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="bg-white p-4 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500 text-center">
            Log a few more sessions and matches to unlock automatic bottleneck
            and balance alerts.
          </div>
        )}
      </section>

      {/* 1. Practice Consistency Calendar Heatmap */}
      <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-blue-600" />
              Practice Consistency
            </h3>
            <p className="text-[11px] text-slate-400">
              Last 14 weeks · blue = practice mins, amber dot = match day
            </p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          <div className="bg-slate-50 rounded-xl p-2 text-center">
            <div className="text-[9px] font-bold uppercase text-slate-400">
              Days/Wk
            </div>
            <div className="text-sm font-black text-slate-800">
              {calendar.activeDaysPerWeek}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-2 text-center">
            <div className="text-[9px] font-bold uppercase text-slate-400">
              Avg/Wk
            </div>
            <div className="text-sm font-black text-blue-600">
              {formatDurationHm(calendar.avgWeeklyMinutes)}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-2 text-center">
            <div className="text-[9px] font-bold uppercase text-slate-400">
              Streak
            </div>
            <div className="text-sm font-black text-emerald-600">
              {calendar.currentStreakDays}d
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-2 text-center">
            <div className="text-[9px] font-bold uppercase text-slate-400">
              Best
            </div>
            <div className="text-sm font-black text-slate-700">
              {calendar.bestStreakDays}d
            </div>
          </div>
        </div>

        <EChart option={calendarOption} className="h-36 w-full" />
      </section>

      {/* 2. Priority Compliance — Planned vs Actual Training Time */}
      <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-indigo-600" />
              Priority Compliance
            </h3>
            <p className="text-[11px] text-slate-400">
              Actual practice share vs. target share from skill priorities
            </p>
          </div>
          {priorityCompliance.complianceScore !== null && (
            <div
              className={`px-2.5 py-1 rounded-xl text-xs font-black flex-shrink-0 ${
                priorityCompliance.complianceScore >= 80
                  ? "bg-emerald-50 text-emerald-700"
                  : priorityCompliance.complianceScore >= 60
                    ? "bg-amber-50 text-amber-700"
                    : "bg-rose-50 text-rose-700"
              }`}
            >
              {priorityCompliance.complianceScore}% fit
            </div>
          )}
        </div>

        {priorityCompliance.items.length > 0 &&
        priorityCompliance.totalMinutes > 0 ? (
          <>
            <div style={{ height: `${complianceHeight}px` }}>
              <EChart option={complianceOption} className="h-full w-full" />
            </div>
            <div className="flex items-center justify-center gap-4 text-[10px] text-slate-500 pt-1">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Under priority
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                On target (±4%)
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Over priority
              </span>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-400 text-center py-6">
            No training time recorded in this timeframe yet.
          </p>
        )}
      </section>

      {/* 3. Training Time Repartition (Weekly Stacked + Share Donut) */}
      <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <PieChartIcon className="w-4 h-4 text-violet-600" />
              Training Time Repartition
            </h3>
            <p className="text-[11px] text-slate-400">
              {formatDurationHm(timeRepartition.totalMinutes)} total across{" "}
              {timeRepartition.slices.length} skills
            </p>
          </div>
          <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setRepartitionMode("weekly")}
              className={`px-2 py-1 rounded-md transition-colors ${
                repartitionMode === "weekly"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              By Week
            </button>
            <button
              type="button"
              onClick={() => setRepartitionMode("donut")}
              className={`px-2 py-1 rounded-md transition-colors ${
                repartitionMode === "donut"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Share
            </button>
          </div>
        </div>

        {timeRepartition.totalMinutes > 0 ? (
          <>
            {repartitionMode === "weekly" ? (
              <EChart
                option={weeklyRepartitionOption}
                className="h-52 w-full"
              />
            ) : (
              <div className="relative">
                <EChart
                  option={donutRepartitionOption}
                  className="h-52 w-full"
                />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-lg font-black text-slate-800">
                    {formatDurationHm(timeRepartition.totalMinutes)}
                  </div>
                  <div className="text-[10px] font-semibold uppercase text-slate-400">
                    Total
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {timeRepartition.slices.map((s) => (
                <button
                  key={s.skillId}
                  type="button"
                  onClick={() => onSelectSkill?.(s.skillId)}
                  className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-left transition-colors"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="text-[11px] font-semibold text-slate-700 truncate">
                      {s.skillName}
                    </span>
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 flex-shrink-0">
                    {s.sharePct}%
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-400 text-center py-6">
            Record training sessions to see your skill time distribution.
          </p>
        )}
      </section>

      {/* 4. Skill Health Matrix — Weakness & Neglect Quadrant */}
      <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-2.5">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Target className="w-4 h-4 text-rose-500" />
            Skill Health Matrix
          </h3>
          <p className="text-[11px] text-slate-400">
            Bubble size = priority · color = trend (green up, blue steady, rose
            down)
          </p>
        </div>

        {practicedHealth.length > 0 ? (
          <EChart
            option={healthMatrixOption}
            className="h-64 w-full"
            onChartClick={(params) => {
              const data = params.data as { skillId?: string } | undefined;
              if (data?.skillId) onSelectSkill?.(data.skillId);
            }}
          />
        ) : (
          <p className="text-xs text-slate-400 text-center py-6">
            Practice at least one skill to populate the health quadrant.
          </p>
        )}
      </section>
    </div>
  );
}
