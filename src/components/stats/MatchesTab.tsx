import { useMemo, useState } from "react";
import { BarChart2, Crosshair, Layers, TrendingUp } from "lucide-react";
import type {
  MatchContextBreakdown,
  MatchFormAnalytics,
  ScoringProfileData,
} from "../../lib/analytics.ts";
import { EChart, type CaromChartOption } from "../EChart.tsx";

interface MatchesTabProps {
  form: MatchFormAnalytics;
  contexts: MatchContextBreakdown;
  scoringProfile: ScoringProfileData;
  targetMatchAverage?: number | null;
  targetHighRun?: number | null;
}

type FormMetric = "average" | "successRate" | "highRun";
type ContextDim = "matchType" | "tableSize" | "opponentLevel" | "outcome";
type ScatterColorBy = "outcome" | "matchType" | "tableSize";

export function MatchesTab({
  form,
  contexts,
  scoringProfile,
  targetMatchAverage = null,
  targetHighRun = null,
}: MatchesTabProps) {
  const [formMetric, setFormMetric] = useState<FormMetric>("average");
  const [contextDim, setContextDim] = useState<ContextDim>("matchType");
  const [scatterColorBy, setScatterColorBy] =
    useState<ScatterColorBy>("outcome");

  // Chart 9: Match Form + Rolling-5 + Prior 7d Practice Hours Overlay
  const formChartOption = useMemo<CaromChartOption>(() => {
    const xData = form.series.map((p) => p.date);
    const values = form.series.map((p) =>
      formMetric === "average"
        ? p.average
        : formMetric === "successRate"
          ? p.successRate
          : p.highRun
    );
    const rolling = form.series.map((p) =>
      formMetric === "average"
        ? p.rolling5Average
        : formMetric === "successRate"
          ? p.rolling5SuccessRate
          : p.rolling5HighRun
    );
    const pbVal = values.length > 0 ? Math.max(...values) : 0;
    const metricLabel =
      formMetric === "average"
        ? "Avg"
        : formMetric === "successRate"
          ? "Success %"
          : "High Run";

    const objectiveGoal =
      formMetric === "average"
        ? targetMatchAverage
        : formMetric === "highRun"
          ? targetHighRun
          : null;

    const markLineData: Array<Record<string, unknown>> = [];
    if (pbVal > 0) {
      markLineData.push({
        yAxis: pbVal,
        lineStyle: { color: "#10B981", type: "dashed", width: 1.2 },
        label: {
          formatter: `PB ${pbVal}${formMetric === "successRate" ? "%" : ""}`,
          position: "insideEndTop",
          color: "#059669",
          fontSize: 9,
          fontWeight: 700,
        },
      });
    }
    if (objectiveGoal !== null && objectiveGoal > 0) {
      markLineData.push({
        yAxis: objectiveGoal,
        lineStyle: { color: "#7C3AED", type: "dashed", width: 1.5 },
        label: {
          formatter: `Goal ${objectiveGoal}`,
          position: "insideStartTop",
          color: "#6D28D9",
          fontSize: 9,
          fontWeight: 700,
        },
      });
    }

    return {
      animationDuration: 260,
      tooltip: {
        trigger: "axis",
        confine: true,
        formatter: (params: unknown) => {
          const item = Array.isArray(params) ? params[0] : params;
          const idx = (item as { dataIndex?: number })?.dataIndex ?? 0;
          const pt = form.series[idx];
          if (!pt) return "";
          const badge = [pt.matchType, pt.tableSize, pt.outcome]
            .filter(Boolean)
            .join(" · ");
          const lines = [
            `<strong>${pt.date}</strong> vs ${pt.adversary} (${pt.level})`,
            `<span style="color:#64748B">${badge}</span>`,
            `Avg: <b>${pt.average}</b> (Roll-5: ${pt.rolling5Average}) · Run: <b>${pt.highRun}</b>`,
            `Score: ${pt.points} pts / ${pt.innings} inn (${pt.successRate}%)`,
            `Prior 7d practice: <b>${pt.prior7dPracticeHours}h</b>`,
          ];
          if (pt.notes) {
            const snippet =
              pt.notes.length > 68 ? `${pt.notes.slice(0, 67)}…` : pt.notes;
            lines.push(`<i>"${snippet}"</i>`);
          }
          return lines.join("<br/>");
        },
      },
      legend: {
        top: 0,
        left: "center",
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { color: "#64748B", fontSize: 10 },
      },
      grid: { top: 34, right: 34, bottom: 24, left: 38 },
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
          max: formMetric === "successRate" ? 100 : undefined,
          splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
          axisLabel: {
            color: "#94A3B8",
            fontSize: 10,
            formatter: formMetric === "successRate" ? "{value}%" : "{value}",
          },
        },
        {
          type: "value",
          min: 0,
          splitLine: { show: false },
          axisLabel: { color: "#94A3B8", fontSize: 9, formatter: "{value}h" },
        },
      ],
      series: [
        {
          name: "7d Practice",
          type: "bar",
          yAxisIndex: 1,
          barMaxWidth: 14,
          itemStyle: {
            color: "rgba(148, 163, 184, 0.25)",
            borderRadius: [3, 3, 0, 0],
          },
          data: form.series.map((p) => p.prior7dPracticeHours),
        },
        {
          name: metricLabel,
          type: "line",
          showSymbol: true,
          symbolSize: 6,
          lineStyle: { color: "#93C5FD", width: 1.5 },
          itemStyle: { color: "#3B82F6" },
          data: values,
          markLine:
            markLineData.length > 0
              ? {
                  silent: true,
                  symbol: "none",
                  data: markLineData,
                }
              : undefined,
        },
        {
          name: "5-Match Trend",
          type: "line",
          smooth: true,
          showSymbol: false,
          lineStyle: { color: "#1D4ED8", width: 3 },
          itemStyle: { color: "#1D4ED8" },
          data: rolling,
        },
      ],
    };
  }, [form, formMetric, targetMatchAverage, targetHighRun]);

  // Chart 10: Contextual Weakness Breakdown
  const activeBuckets = useMemo(() => {
    switch (contextDim) {
      case "matchType":
        return contexts.byMatchType;
      case "tableSize":
        return contexts.byTableSize;
      case "opponentLevel":
        return contexts.byOpponentLevel;
      case "outcome":
        return contexts.byOutcome;
    }
  }, [contexts, contextDim]);

  const contextChartOption = useMemo<CaromChartOption>(() => {
    return {
      animationDuration: 260,
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        confine: true,
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const idx = (arr[0] as { dataIndex?: number })?.dataIndex ?? 0;
          const b = activeBuckets[idx];
          if (!b) return "";
          const lines = [
            `<strong>${b.label}</strong> (n=${b.count})`,
            `Average: <b>${b.average}</b>`,
            `Avg High Run: <b>${b.avgHighRun}</b>`,
            `Success Rate: <b>${b.successRate}%</b>`,
          ];
          if (b.winRatePct !== null) {
            lines.push(`Win Rate: <b>${b.winRatePct}%</b>`);
          }
          return lines.join("<br/>");
        },
      },
      legend: {
        top: 0,
        left: "center",
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { color: "#64748B", fontSize: 10 },
      },
      grid: { top: 34, right: 34, bottom: 32, left: 36 },
      xAxis: {
        type: "category",
        data: activeBuckets.map((b) => {
          const shortLbl =
            b.label === "Intermediate" ? "Interm." : b.label;
          return `${shortLbl}\n(n=${b.count})`;
        }),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          interval: 0,
          color: "#334155",
          fontSize: 9.5,
          fontWeight: 600,
          lineHeight: 13,
        },
      },
      yAxis: [
        {
          type: "value",
          splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
          axisLabel: { color: "#94A3B8", fontSize: 10 },
        },
        {
          type: "value",
          splitLine: { show: false },
          axisLabel: { color: "#94A3B8", fontSize: 10 },
        },
      ],
      series: [
        {
          name: "Average",
          type: "bar",
          yAxisIndex: 0,
          barMaxWidth: 22,
          itemStyle: { color: "#2563EB", borderRadius: [4, 4, 0, 0] },
          data: activeBuckets.map((b) => b.average),
        },
        {
          name: "Avg High Run",
          type: "bar",
          yAxisIndex: 1,
          barMaxWidth: 22,
          itemStyle: { color: "#10B981", borderRadius: [4, 4, 0, 0] },
          data: activeBuckets.map((b) => b.avgHighRun),
        },
      ],
    };
  }, [activeBuckets]);

  // Chart 11: Scoring Profile Scatter (Average vs High Run)
  const scatterOption = useMemo<CaromChartOption>(() => {
    const colorMap: Record<string, string> = {
      Win: "#10B981",
      Loss: "#F43F5E",
      Draw: "#64748B",
      Unrecorded: "#94A3B8",
      Friendly: "#3B82F6",
      Competition: "#F59E0B",
      "2.8m": "#2563EB",
      "3.1m": "#9333EA",
    };

    const groups = new Map<string, typeof scoringProfile.points>();
    for (const pt of scoringProfile.points) {
      const key =
        scatterColorBy === "outcome"
          ? pt.outcome ?? "Unrecorded"
          : scatterColorBy === "matchType"
            ? pt.matchType
            : pt.tableSize;
      const list = groups.get(key);
      if (list) list.push(pt);
      else groups.set(key, [pt]);
    }

    const maxAvg = Math.max(
      1,
      ...scoringProfile.points.map((p) => p.average)
    );
    const maxRun = Math.max(
      5,
      ...scoringProfile.points.map((p) => p.highRun)
    );

    const series = Array.from(groups.entries()).map(([label, pts], idx) => ({
      name: label,
      type: "scatter" as const,
      symbolSize: 10,
      itemStyle: {
        color: colorMap[label] ?? "#2563EB",
        opacity: 0.85,
        borderColor: "#FFFFFF",
        borderWidth: 1.5,
      },
      data: pts.map((p) => ({
        value: [p.average, p.highRun],
        meta: p,
      })),
      markLine:
        idx === 0 && scoringProfile.points.length >= 3
          ? {
              silent: true,
              symbol: "none",
              lineStyle: {
                color: "#CBD5E1",
                type: "dashed" as const,
                width: 1.2,
              },
              label: { show: false },
              data: [
                { xAxis: scoringProfile.medianAverage },
                { yAxis: scoringProfile.medianHighRun },
              ],
            }
          : undefined,
    }));

    return {
      animationDuration: 260,
      tooltip: {
        confine: true,
        formatter: (params: unknown) => {
          const meta = (
            params as {
              data?: { meta?: ScoringProfileData["points"][number] };
            }
          )?.data?.meta;
          if (!meta) return "";
          return [
            `<strong>${meta.date}</strong> vs ${meta.adversary}`,
            `Avg: <b>${meta.average}</b> · High Run: <b>${meta.highRun}</b>`,
            `${meta.points} pts / ${meta.innings} inn · ${meta.tableSize} · ${meta.matchType}`,
            meta.outcome ? `Outcome: <b>${meta.outcome}</b>` : "",
          ]
            .filter(Boolean)
            .join("<br/>");
        },
      },
      legend: {
        top: 0,
        right: 0,
        itemWidth: 9,
        itemHeight: 9,
        textStyle: { color: "#64748B", fontSize: 10 },
      },
      grid: { top: 28, right: 16, bottom: 32, left: 38 },
      xAxis: {
        type: "value",
        name: "Match Average (Moyenne)",
        nameLocation: "middle",
        nameGap: 20,
        nameTextStyle: { color: "#64748B", fontSize: 10 },
        min: 0,
        max: Number((maxAvg * 1.15).toFixed(2)),
        splitLine: { lineStyle: { color: "#F1F5F9" } },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        name: "High Run",
        nameTextStyle: { color: "#64748B", fontSize: 10 },
        min: 0,
        max: Math.ceil(maxRun * 1.15),
        splitLine: { lineStyle: { color: "#F1F5F9" } },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      series,
    };
  }, [scoringProfile, scatterColorBy]);

  if (form.series.length === 0) {
    return (
      <div className="text-center p-8 bg-white rounded-2xl border border-dashed border-slate-200">
        <BarChart2 className="w-12 h-12 mx-auto mb-3 opacity-20" />
        <p className="text-sm text-slate-500">
          No matches logged for this timeframe &amp; modality yet.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-8">
      {/* Match KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm text-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
            Rolling-5 Avg
          </div>
          <div className="text-2xl font-black text-blue-600 mt-0.5">
            {form.rolling5Average.toFixed(2)}
          </div>
          <div
            className={`text-[10px] font-bold mt-0.5 ${
              form.rollingDelta >= 0 ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {form.rollingDelta >= 0 ? "+" : ""}
            {form.rollingDelta.toFixed(2)} vs {form.overallAverage.toFixed(2)}{" "}
            overall
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm text-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
            Win Rate
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-0.5">
            {form.winRatePct !== null ? `${form.winRatePct}%` : "—"}
          </div>
          <div className="text-[10px] font-semibold text-slate-400 mt-0.5">
            {form.wins}W · {form.draws}D · {form.losses}L
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm text-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
            Best Avg / Success
          </div>
          <div className="text-lg font-black text-slate-800 mt-0.5">
            {form.bestAverage.toFixed(2)}{" "}
            <span className="text-xs font-bold text-purple-600">
              · {form.overallSuccessRate}%
            </span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm text-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
            Best High Run
          </div>
          <div className="text-2xl font-black text-emerald-500 mt-0.5">
            {form.overallHighRun}
          </div>
        </div>
      </div>

      {/* 9. Match Form & Practice Volume Overlay */}
      <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              Match Form &amp; Training Transfer
            </h3>
            <p className="text-[11px] text-slate-400">
              5-match trend overlaid on prior 7-day practice hours
            </p>
          </div>
        </div>

        <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold w-fit">
          {(
            [
              ["average", "Avg (Moy.)"],
              ["successRate", "Success %"],
              ["highRun", "High Run"],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFormMetric(k)}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                formMetric === k
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <EChart option={formChartOption} className="h-56 w-full" />
      </section>

      {/* 10. Contextual Weakness Breakdown */}
      <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-indigo-600" />
            Contextual Breakdown
          </h3>
          <p className="text-[11px] text-slate-400">
            Spot performance drops by pressure, table size, or opponent level
          </p>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5 hide-scrollbar">
          {(
            [
              ["matchType", "Match Type"],
              ["tableSize", "Table Size"],
              ["opponentLevel", "Opponent"],
              ["outcome", "Outcome"],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setContextDim(k)}
              className={`whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                contextDim === k
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-slate-50 text-slate-600 border-slate-200"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {activeBuckets.length > 0 ? (
          <EChart option={contextChartOption} className="h-52 w-full" />
        ) : (
          <p className="text-xs text-slate-400 text-center py-6">
            No matches tagged for this dimension yet.
          </p>
        )}
      </section>

      {/* 11. Scoring Profile Scatter (Steadiness vs Explosiveness) */}
      <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <Crosshair className="w-4 h-4 text-emerald-600" />
              Steadiness vs. Explosiveness
            </h3>
            <p className="text-[11px] text-slate-400">
              Match Avg vs. High Run (dashed lines = median)
            </p>
          </div>
        </div>

        <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold w-fit">
          {(
            [
              ["outcome", "By Outcome"],
              ["matchType", "By Type"],
              ["tableSize", "By Table"],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setScatterColorBy(k)}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                scatterColorBy === k
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <EChart option={scatterOption} className="h-60 w-full" />
        <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500">
          <div className="bg-slate-50 rounded-lg px-2 py-1">
            <b>Top-Right:</b> Complete match (high avg + big run)
          </div>
          <div className="bg-slate-50 rounded-lg px-2 py-1">
            <b>Top-Left:</b> Streaky (one big run, many 0 innings)
          </div>
          <div className="bg-slate-50 rounded-lg px-2 py-1">
            <b>Bottom-Right:</b> Steady grinder (consistent points)
          </div>
          <div className="bg-slate-50 rounded-lg px-2 py-1">
            <b>Bottom-Left:</b> Off day / tough layout
          </div>
        </div>
      </section>
    </div>
  );
}
