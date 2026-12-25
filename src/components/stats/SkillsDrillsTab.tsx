import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  Compass,
  Play,
  TrendingUp,
} from "lucide-react";
import type { Skill, TrainingSession } from "../../types.ts";
import {
  buildDrillLookup,
  computeDrillDeepDive,
  type DrillMomentumItem,
  type ErrorCauseAnalytics,
  type SkillRadarData,
} from "../../lib/analytics.ts";
import { EChart, type CaromChartOption } from "../EChart.tsx";

interface SkillsDrillsTabProps {
  skills: Skill[];
  sessionsInWindow: TrainingSession[];
  radar: SkillRadarData;
  errorCauses: ErrorCauseAnalytics;
  drillMomentum: DrillMomentumItem[];
  focusedDrillId: string | null;
  focusedSkillId: string | null;
  onStartTraining?: (skillId: string, drillId: string) => void;
}

type MomentumFilter = "all" | "attention" | "improving" | "mastered";

const STATUS_BADGE: Record<
  DrillMomentumItem["status"],
  { label: string; cls: string }
> = {
  regressing: { label: "Dropping", cls: "bg-rose-100 text-rose-700" },
  plateaued: { label: "Plateau", cls: "bg-amber-100 text-amber-800" },
  needs_work: { label: "Needs Work", cls: "bg-orange-100 text-orange-700" },
  improving: { label: "Improving", cls: "bg-emerald-100 text-emerald-700" },
  steady: { label: "Steady", cls: "bg-slate-100 text-slate-600" },
  mastered: { label: "Mastered", cls: "bg-blue-100 text-blue-700" },
};

function shortName(s: string, max = 14): string {
  const compact = s
    .replace(/^Rappels de /i, "Rappels ")
    .replace(/^Prises d'/i, "Prises ")
    .replace(/^Billes en /i, "")
    .replace(/^Technique /i, "Tech. ")
    .replace(/^Protocole /i, "Proto. ");
  return compact.length > max ? `${compact.slice(0, max - 1)}…` : compact;
}

export function SkillsDrillsTab({
  skills,
  sessionsInWindow,
  radar,
  errorCauses,
  drillMomentum,
  focusedDrillId,
  focusedSkillId,
  onStartTraining,
}: SkillsDrillsTabProps) {
  const [radarMode, setRadarMode] = useState<"skill" | "difficulty">("skill");
  const [errorMode, setErrorMode] = useState<"skill" | "trend">("skill");
  const [momentumFilter, setMomentumFilter] = useState<MomentumFilter>("all");
  const deepDiveRef = useRef<HTMLElement | null>(null);

  const drillLookup = useMemo(() => buildDrillLookup(skills), [skills]);

  const drillOptions = useMemo(() => {
    const ids = Array.from(new Set(sessionsInWindow.map((s) => s.drillId)));
    return ids
      .map((id) => {
        const ref = drillLookup.get(id);
        return {
          id,
          skillId: ref?.skill.id ?? "",
          name: ref ? `${ref.skill.icon} ${ref.drill.name}` : id,
          plainName: ref?.drill.name ?? id,
        };
      })
      .sort((a, b) => a.plainName.localeCompare(b.plainName));
  }, [sessionsInWindow, drillLookup]);

  const [selectedDrillId, setSelectedDrillId] = useState<string>(
    focusedDrillId ?? drillOptions[0]?.id ?? ""
  );

  // Sync incoming cross-tab focus
  useEffect(() => {
    if (focusedDrillId && drillOptions.some((d) => d.id === focusedDrillId)) {
      setSelectedDrillId(focusedDrillId);
      setTimeout(() => {
        deepDiveRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 60);
    } else if (focusedSkillId) {
      const match = drillOptions.find((d) => d.skillId === focusedSkillId);
      if (match) setSelectedDrillId(match.id);
    }
  }, [focusedDrillId, focusedSkillId, drillOptions]);

  useEffect(() => {
    if (
      drillOptions.length > 0 &&
      !drillOptions.some((d) => d.id === selectedDrillId)
    ) {
      setSelectedDrillId(drillOptions[0].id);
    }
  }, [drillOptions, selectedDrillId]);

  // Chart 5: Skill / Difficulty Radar
  const radarOption = useMemo<CaromChartOption>(() => {
    const useSkill = radarMode === "skill" && radar.bySkill.length >= 3;
    const indicators = useSkill
      ? radar.bySkill.map((s) => ({
          name: `${s.icon} ${shortName(s.skillName, 11)}`,
          max: 100,
        }))
      : radar.byDifficulty.map((d) => ({ name: d.difficulty, max: 100 }));

    const curValues = useSkill
      ? radar.bySkill.map((s) => s.currentPct)
      : radar.byDifficulty.map((d) => d.currentPct);
    const prevValues = useSkill
      ? radar.bySkill.map((s) => s.previousPct)
      : radar.byDifficulty.map((d) => d.previousPct);

    return {
      tooltip: { confine: true },
      legend: {
        bottom: 0,
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { color: "#64748B", fontSize: 10 },
      },
      radar: {
        radius: "62%",
        center: ["50%", "46%"],
        indicator: indicators,
        axisName: { color: "#475569", fontSize: 10, fontWeight: 600 },
        splitNumber: 4,
        splitArea: {
          areaStyle: { color: ["#FFFFFF", "#F8FAFC"] },
        },
      },
      series: [
        {
          type: "radar",
          data: [
            {
              value: prevValues,
              name: radar.previousLabel,
              symbol: "none",
              lineStyle: { color: "#94A3B8", width: 1.5, type: "dashed" },
              areaStyle: { color: "rgba(148, 163, 184, 0.14)" },
              itemStyle: { color: "#94A3B8" },
            },
            {
              value: curValues,
              name: radar.currentLabel,
              symbolSize: 5,
              lineStyle: { color: "#2563EB", width: 2.5 },
              areaStyle: { color: "rgba(37, 99, 235, 0.22)" },
              itemStyle: { color: "#2563EB" },
            },
          ],
        },
      ],
    };
  }, [radar, radarMode]);

  // Chart 6: Error Cause Breakdown (By Skill or Trend)
  const errorBySkillOption = useMemo<CaromChartOption>(() => {
    const rows = errorCauses.bySkill.slice(0, 7).reverse();
    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        confine: true,
      },
      legend: {
        top: 0,
        left: "center",
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { color: "#64748B", fontSize: 10 },
      },
      grid: { top: 28, right: 14, bottom: 20, left: 112 },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      yAxis: {
        type: "category",
        data: rows.map((r) => `${r.icon} ${shortName(r.skillName, 14)}`),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#334155", fontSize: 9.5, fontWeight: 600 },
      },
      series: [
        {
          name: "Technique",
          type: "bar",
          stack: "err",
          barMaxWidth: 14,
          itemStyle: { color: "#F43F5E" },
          data: rows.map((r) => r.Technique),
        },
        {
          name: "Conception",
          type: "bar",
          stack: "err",
          barMaxWidth: 14,
          itemStyle: { color: "#F59E0B" },
          data: rows.map((r) => r.Conception),
        },
        {
          name: "Mental",
          type: "bar",
          stack: "err",
          barMaxWidth: 14,
          itemStyle: { color: "#8B5CF6", borderRadius: [0, 4, 4, 0] },
          data: rows.map((r) => r.Mental),
        },
      ],
    };
  }, [errorCauses]);

  const errorTrendOption = useMemo<CaromChartOption>(() => {
    const buckets = errorCauses.trend;
    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        confine: true,
      },
      legend: {
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { color: "#64748B", fontSize: 10 },
      },
      grid: { top: 26, right: 12, bottom: 24, left: 32 },
      xAxis: {
        type: "category",
        data: buckets.map((b) => b.periodLabel),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        minInterval: 1,
        splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      series: [
        {
          name: "Technique",
          type: "bar",
          stack: "err",
          barMaxWidth: 20,
          itemStyle: { color: "#F43F5E" },
          data: buckets.map((b) => b.Technique),
        },
        {
          name: "Conception",
          type: "bar",
          stack: "err",
          barMaxWidth: 20,
          itemStyle: { color: "#F59E0B" },
          data: buckets.map((b) => b.Conception),
        },
        {
          name: "Mental",
          type: "bar",
          stack: "err",
          barMaxWidth: 20,
          itemStyle: { color: "#8B5CF6", borderRadius: [4, 4, 0, 0] },
          data: buckets.map((b) => b.Mental),
        },
      ],
    };
  }, [errorCauses]);

  // Chart 7: Filtered Drill Momentum items
  const filteredMomentum = useMemo(() => {
    return drillMomentum.filter((item) => {
      if (momentumFilter === "attention") {
        return (
          item.status === "regressing" ||
          item.status === "plateaued" ||
          item.status === "needs_work"
        );
      }
      if (momentumFilter === "improving") return item.status === "improving";
      if (momentumFilter === "mastered") return item.status === "mastered";
      return true;
    });
  }, [drillMomentum, momentumFilter]);

  // Chart 8: Single-Drill Deep Dive
  const selectedRef = drillLookup.get(selectedDrillId) ?? null;
  const selectedDrill = selectedRef?.drill ?? null;
  const selectedSkill = selectedRef?.skill ?? null;

  const drillSessions = useMemo(
    () => sessionsInWindow.filter((s) => s.drillId === selectedDrillId),
    [sessionsInWindow, selectedDrillId]
  );

  const deepDive = useMemo(
    () => computeDrillDeepDive(drillSessions, selectedDrill),
    [drillSessions, selectedDrill]
  );

  const deepDiveOption = useMemo<CaromChartOption>(() => {
    const xData = deepDive.series.map((p) => p.date);
    const maxVal = Math.max(
      deepDive.targetLineValue ?? 0,
      ...deepDive.series.map((p) => p.value)
    );
    const yMax = deepDive.isSuccessRate
      ? 100
      : Math.max(10, Math.ceil(maxVal * 1.15));

    return {
      tooltip: {
        trigger: "axis",
        confine: true,
        formatter: (params: unknown) => {
          const item = Array.isArray(params) ? params[0] : params;
          const idx = (item as { dataIndex?: number })?.dataIndex ?? 0;
          const pt = deepDive.series[idx];
          if (!pt) return "";
          const lines = [`<strong>${pt.date}</strong> · ${pt.durationMinutes}m`];
          if (deepDive.isSuccessRate) {
            lines.push(
              `Success: <b>${pt.value}%</b> (${pt.score}/${pt.attempts ?? "?"}) · Trend: ${pt.rolling3}%`
            );
          } else {
            lines.push(
              `Score: <b>${pt.value}</b> (${pt.targetRatioPct}% of target) · Trend: ${pt.rolling3}`
            );
          }
          if (pt.errorCauses.length > 0) {
            lines.push(`Errors: <b>${pt.errorCauses.join(", ")}</b>`);
          }
          if (pt.notes) {
            const snippet =
              pt.notes.length > 70 ? `${pt.notes.slice(0, 69)}…` : pt.notes;
            lines.push(`<i>"${snippet}"</i>`);
          }
          return lines.join("<br/>");
        },
      },
      legend: {
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { color: "#64748B", fontSize: 10 },
      },
      grid: { top: 28, right: 12, bottom: 24, left: 38 },
      xAxis: {
        type: "category",
        data: xData,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#94A3B8", fontSize: 9 },
      },
      yAxis: [
        {
          type: "value",
          min: 0,
          max: yMax,
          splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
          axisLabel: {
            color: "#94A3B8",
            fontSize: 10,
            formatter: deepDive.isSuccessRate ? "{value}%" : "{value}",
          },
        },
        {
          type: "value",
          show: false,
          max: Math.max(
            60,
            ...deepDive.series.map((p) => p.durationMinutes * 3)
          ),
        },
      ],
      series: [
        {
          name: "Duration",
          type: "bar",
          yAxisIndex: 1,
          barMaxWidth: 14,
          itemStyle: {
            color: "rgba(148, 163, 184, 0.22)",
            borderRadius: [3, 3, 0, 0],
          },
          data: deepDive.series.map((p) => p.durationMinutes),
        },
        {
          name: "Session",
          type: "line",
          smooth: false,
          showSymbol: true,
          symbolSize: 6,
          lineStyle: { color: "#A855F7", width: 2 },
          itemStyle: { color: "#9333EA" },
          data: deepDive.series.map((p) => p.value),
          markLine:
            deepDive.targetLineValue !== null
              ? {
                  silent: true,
                  symbol: "none",
                  lineStyle: { color: "#10B981", type: "dashed", width: 1.5 },
                  label: {
                    formatter: `Target ${deepDive.targetLineValue}${deepDive.isSuccessRate ? "%" : ""}`,
                    position: "insideEndTop",
                    color: "#059669",
                    fontSize: 9,
                    fontWeight: 700,
                  },
                  data: [{ yAxis: deepDive.targetLineValue }],
                }
              : undefined,
        },
        {
          name: "3-Ses Trend",
          type: "line",
          smooth: true,
          showSymbol: false,
          lineStyle: { color: "#1D4ED8", width: 2.5, type: "solid" },
          itemStyle: { color: "#1D4ED8" },
          data: deepDive.series.map((p) => p.rolling3),
        },
      ],
    };
  }, [deepDive]);

  if (sessionsInWindow.length === 0) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-dashed border-slate-200 text-center space-y-2">
        <Activity className="w-10 h-10 mx-auto text-slate-300" />
        <p className="text-sm font-semibold text-slate-600">
          No drill sessions in this filter scope.
        </p>
        <p className="text-xs text-slate-400">
          Try widening the timeframe or modality filter above.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-8">
      {/* 5. Skill / Difficulty Radar */}
      <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-blue-600" />
              Mastery Profile Radar
            </h3>
            <p className="text-[11px] text-slate-400">
              {radar.currentLabel} vs {radar.previousLabel} (% of target)
            </p>
          </div>
          <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setRadarMode("skill")}
              className={`px-2 py-1 rounded-md transition-colors ${
                radarMode === "skill"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Skills
            </button>
            <button
              type="button"
              onClick={() => setRadarMode("difficulty")}
              className={`px-2 py-1 rounded-md transition-colors ${
                radarMode === "difficulty"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Difficulty
            </button>
          </div>
        </div>

        <EChart option={radarOption} className="h-64 w-full" />
      </section>

      {/* 6. Root Error Cause Analysis */}
      <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-rose-500" />
              Root Error Causes
            </h3>
            <p className="text-[11px] text-slate-400">
              {errorCauses.taggedSessions} of {errorCauses.totalSessions}{" "}
              sessions tagged
            </p>
          </div>
          <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setErrorMode("skill")}
              className={`px-2 py-1 rounded-md transition-colors ${
                errorMode === "skill"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              By Skill
            </button>
            <button
              type="button"
              onClick={() => setErrorMode("trend")}
              className={`px-2 py-1 rounded-md transition-colors ${
                errorMode === "trend"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Trend
            </button>
          </div>
        </div>

        {errorCauses.taggedSessions > 0 ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-rose-50 border border-rose-100 rounded-xl p-2 text-center">
                <div className="text-[9px] font-bold uppercase text-rose-600">
                  Technique
                </div>
                <div className="text-base font-black text-rose-700">
                  {errorCauses.sharesPct.Technique}%
                </div>
                <div className="text-[10px] text-rose-500">
                  {errorCauses.totals.Technique} tags
                </div>
              </div>
              <div className="bg-amber-50 border border-amber-100 rounded-xl p-2 text-center">
                <div className="text-[9px] font-bold uppercase text-amber-700">
                  Conception
                </div>
                <div className="text-base font-black text-amber-800">
                  {errorCauses.sharesPct.Conception}%
                </div>
                <div className="text-[10px] text-amber-600">
                  {errorCauses.totals.Conception} tags
                </div>
              </div>
              <div className="bg-violet-50 border border-violet-100 rounded-xl p-2 text-center">
                <div className="text-[9px] font-bold uppercase text-violet-600">
                  Mental
                </div>
                <div className="text-base font-black text-violet-700">
                  {errorCauses.sharesPct.Mental}%
                </div>
                <div className="text-[10px] text-violet-500">
                  {errorCauses.totals.Mental} tags
                </div>
              </div>
            </div>

            {errorMode === "skill" ? (
              <div
                style={{
                  height: `${Math.max(165, Math.min(7, errorCauses.bySkill.length) * 30 + 44)}px`,
                }}
              >
                <EChart option={errorBySkillOption} className="h-full w-full" />
              </div>
            ) : (
              <EChart option={errorTrendOption} className="h-48 w-full" />
            )}
          </>
        ) : (
          <p className="text-xs text-slate-400 text-center py-5">
            Tag sessions with Technique, Conception, or Mental on the Summary
            screen to pinpoint what causes misses.
          </p>
        )}
      </section>

      {/* 7. Drill Momentum & Plateau Tracker */}
      <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            Drill Momentum &amp; Plateaus
          </h3>
          <p className="text-[11px] text-slate-400">
            Early → Recent % of target (tap a drill to inspect below)
          </p>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5 hide-scrollbar">
          {(
            [
              ["all", `All (${drillMomentum.length})`],
              ["attention", "Stuck / Drop"],
              ["improving", "Improving"],
              ["mastered", "Mastered"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMomentumFilter(key)}
              className={`whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                momentumFilter === key
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-slate-50 text-slate-600 border-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
          {filteredMomentum.length > 0 ? (
            filteredMomentum.map((item) => {
              const badge = STATUS_BADGE[item.status];
              const isSelected = item.drillId === selectedDrillId;
              const barLeft = Math.min(item.earlyPct, item.recentPct, 120);
              const barRight = Math.min(
                Math.max(item.earlyPct, item.recentPct),
                120
              );
              const isPositive = item.deltaPct >= 0;
              return (
                <button
                  key={item.drillId}
                  type="button"
                  onClick={() => {
                    setSelectedDrillId(item.drillId);
                    deepDiveRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition ${
                    isSelected
                      ? "bg-blue-50/70 border-blue-300 ring-1 ring-blue-300"
                      : "bg-slate-50/70 border-slate-100 hover:bg-slate-100/80"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">
                        {item.skillIcon} {item.drillName}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>{item.sessionCount} ses.</span>
                        <span>·</span>
                        <span>{item.daysSinceLast}d ago</span>
                        {item.topErrorCause && (
                          <>
                            <span>·</span>
                            <span className="text-amber-700 font-semibold">
                              #{item.topErrorCause}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span
                        className={`text-[10px] font-black ${
                          item.deltaPct > 3
                            ? "text-emerald-600"
                            : item.deltaPct < -3
                              ? "text-rose-600"
                              : "text-slate-500"
                        }`}
                      >
                        {item.deltaPct > 0 ? "+" : ""}
                        {item.deltaPct}%
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  </div>

                  {/* Visual Early -> Recent dumbbell bar against 100% target line */}
                  <div className="mt-2 relative h-3 flex items-center">
                    <div className="w-full h-1.5 bg-slate-200 rounded-full relative">
                      {/* 100% target tick (scale 0..120 => 83.3%) */}
                      <div
                        className="absolute top-[-3px] bottom-[-3px] w-0.5 bg-emerald-500/80"
                        style={{ left: "83.3%" }}
                        title="100% Target"
                      />
                      {/* Connecting delta segment */}
                      <div
                        className={`absolute top-0 bottom-0 rounded-full ${
                          isPositive ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                        style={{
                          left: `${(barLeft / 120) * 100}%`,
                          width: `${Math.max(2, ((barRight - barLeft) / 120) * 100)}%`,
                        }}
                      />
                      {/* Early dot */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-slate-400 border border-white"
                        style={{
                          left: `${(Math.min(120, item.earlyPct) / 120) * 100}%`,
                        }}
                      />
                      {/* Recent dot */}
                      <div
                        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border border-white ${
                          isPositive ? "bg-blue-600" : "bg-rose-600"
                        }`}
                        style={{
                          left: `${(Math.min(120, item.recentPct) / 120) * 100}%`,
                        }}
                      />
                    </div>
                    <span className="ml-2 text-[10px] font-bold text-slate-600 w-9 text-right flex-shrink-0">
                      {item.recentPct}%
                    </span>
                  </div>
                </button>
              );
            })
          ) : (
            <p className="text-xs text-slate-400 text-center py-4">
              No drills match this status filter.
            </p>
          )}
        </div>
      </section>

      {/* 8. Single-Drill Deep Dive */}
      <section
        ref={deepDiveRef}
        className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Drill Deep Dive
            </h3>
            <p className="text-[11px] text-slate-400">
              Score, 3-session rolling trend, target &amp; session volume
            </p>
          </div>
          {selectedSkill && selectedDrill && onStartTraining && (
            <button
              type="button"
              onClick={() => onStartTraining(selectedSkill.id, selectedDrill.id)}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 text-white rounded-xl text-[11px] font-bold shadow-sm active:scale-95 transition"
            >
              <Play className="w-3 h-3" />
              Train
            </button>
          )}
        </div>

        <select
          value={selectedDrillId}
          onChange={(e) => setSelectedDrillId(e.target.value)}
          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {drillOptions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>

        <div className="grid grid-cols-4 gap-2">
          <div className="bg-slate-50 rounded-xl p-2 text-center">
            <div className="text-[9px] font-bold uppercase text-slate-400">
              Last 5 Avg
            </div>
            <div className="text-sm font-black text-purple-600">
              {deepDive.recentAvgLabel}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-2 text-center">
            <div className="text-[9px] font-bold uppercase text-slate-400">
              Best
            </div>
            <div className="text-sm font-black text-slate-800">
              {deepDive.bestLabel}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-2 text-center">
            <div className="text-[9px] font-bold uppercase text-slate-400">
              Trend
            </div>
            <div
              className={`text-sm font-black ${
                deepDive.trendPositive === true
                  ? "text-emerald-600"
                  : deepDive.trendPositive === false
                    ? "text-rose-600"
                    : "text-slate-600"
              }`}
            >
              {deepDive.trendDeltaLabel}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-2 text-center">
            <div className="text-[9px] font-bold uppercase text-slate-400">
              Spread
            </div>
            <div className="text-xs font-black text-slate-700 leading-tight mt-0.5">
              {deepDive.consistencyLabel}
            </div>
            <div className="text-[9px] text-slate-400">
              {deepDive.consistencyRating}
            </div>
          </div>
        </div>

        <EChart option={deepDiveOption} className="h-56 w-full" />
      </section>
    </div>
  );
}
