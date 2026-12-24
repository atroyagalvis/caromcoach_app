import { useEffect, useMemo, useState } from "react";
import { BarChart2 } from "lucide-react";
import type { MatchRecord, TrainingSession } from "../types.ts";
import {
  computeDrillAnalytics,
  computeMatchAnalytics,
  type CatalogStats,
} from "../lib/stats.ts";
import { EChart, type CaromChartOption } from "./EChart.tsx";

interface StatsViewProps {
  matches: MatchRecord[];
  sessions: TrainingSession[];
  catalogStats: CatalogStats;
}

const BASE_GRID = {
  top: 16,
  right: 12,
  bottom: 24,
  left: 38,
};

function MatchesStats({ matches }: { matches: MatchRecord[] }) {
  const modalities = useMemo(
    () =>
      Array.from(new Set(matches.map((m) => m.gameModality || "Libre"))).sort(),
    [matches]
  );

  const [selectedModality, setSelectedModality] = useState<string>(
    modalities[0] ?? "Libre"
  );

  useEffect(() => {
    if (modalities.length > 0 && !modalities.includes(selectedModality)) {
      setSelectedModality(modalities[0]);
    }
  }, [modalities, selectedModality]);

  const analytics = useMemo(
    () => computeMatchAnalytics(matches, selectedModality),
    [matches, selectedModality]
  );

  const averageChartOption = useMemo<CaromChartOption>(() => {
    const xData = analytics.series.map((p) => String(p.index));
    return {
      grid: BASE_GRID,
      tooltip: {
        trigger: "axis",
        confine: true,
        formatter: (params: unknown) => {
          const item = Array.isArray(params) ? params[0] : params;
          const idx = (item as { dataIndex?: number })?.dataIndex ?? 0;
          const pt = analytics.series[idx];
          if (!pt) return "";
          return `<strong>${pt.date}</strong><br/>vs ${pt.adversary}<br/>Avg: <b>${pt.average}</b>`;
        },
      },
      xAxis: {
        type: "category",
        data: xData,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      series: [
        {
          name: "Average",
          type: "line",
          step: "end",
          showSymbol: analytics.series.length <= 15,
          symbolSize: 6,
          lineStyle: { color: "#2563EB", width: 3 },
          itemStyle: { color: "#2563EB" },
          data: analytics.series.map((p) => p.average),
        },
      ],
    };
  }, [analytics]);

  const successRateChartOption = useMemo<CaromChartOption>(() => {
    const xData = analytics.series.map((p) => String(p.index));
    return {
      grid: BASE_GRID,
      tooltip: {
        trigger: "axis",
        confine: true,
        formatter: (params: unknown) => {
          const item = Array.isArray(params) ? params[0] : params;
          const idx = (item as { dataIndex?: number })?.dataIndex ?? 0;
          const pt = analytics.series[idx];
          if (!pt) return "";
          return `<strong>${pt.date}</strong><br/>Success Rate: <b>${pt.successRate}%</b>`;
        },
      },
      xAxis: {
        type: "category",
        data: xData,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
        axisLabel: { color: "#94A3B8", fontSize: 10, formatter: "{value}%" },
      },
      series: [
        {
          name: "Success Rate",
          type: "line",
          smooth: true,
          showSymbol: analytics.series.length <= 15,
          symbolSize: 6,
          lineStyle: { color: "#9333EA", width: 3 },
          itemStyle: { color: "#9333EA" },
          data: analytics.series.map((p) => p.successRate),
        },
      ],
    };
  }, [analytics]);

  const highRunChartOption = useMemo<CaromChartOption>(() => {
    const xData = analytics.series.map((p) => String(p.index));
    return {
      grid: BASE_GRID,
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        confine: true,
        formatter: (params: unknown) => {
          const item = Array.isArray(params) ? params[0] : params;
          const idx = (item as { dataIndex?: number })?.dataIndex ?? 0;
          const pt = analytics.series[idx];
          if (!pt) return "";
          return `<strong>${pt.date}</strong><br/>High Run: <b>${pt.highRun}</b>`;
        },
      },
      xAxis: {
        type: "category",
        data: xData,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      series: [
        {
          name: "High Run",
          type: "bar",
          barMaxWidth: 28,
          itemStyle: {
            color: "#10B981",
            borderRadius: [4, 4, 0, 0],
          },
          data: analytics.series.map((p) => p.highRun),
        },
      ],
    };
  }, [analytics]);

  if (matches.length === 0) {
    return (
      <div className="text-center p-8 bg-white rounded-2xl border border-dashed border-slate-200">
        <BarChart2 className="w-12 h-12 mx-auto mb-3 opacity-20" />
        <p className="text-sm text-slate-500">
          No match data available yet. Log matches to see progression charts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex gap-2 overflow-x-auto pb-1 hide-scrollbar border-b border-slate-200">
        {modalities.map((mod) => (
          <button
            key={mod}
            type="button"
            onClick={() => setSelectedModality(mod)}
            className={`whitespace-nowrap px-4 py-2 rounded-t-xl text-sm font-bold border-b-2 transition-colors ${
              selectedModality === mod
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:bg-slate-100"
            }`}
          >
            {mod}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col items-center justify-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1 text-center">
            Avg (Moy.)
          </div>
          <div className="text-2xl font-black text-blue-600">
            {analytics.overallAverage}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col items-center justify-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1 text-center">
            Best Avg
          </div>
          <div className="text-2xl font-black text-slate-800">
            {analytics.bestAverage}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col items-center justify-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1 text-center">
            Success Rate
          </div>
          <div className="text-2xl font-black text-purple-600">
            {analytics.overallSuccessRate}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col items-center justify-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1 text-center">
            High Run
          </div>
          <div className="text-2xl font-black text-emerald-500">
            {analytics.overallHighRun}
          </div>
        </div>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-3">
          Average Progression (Moyenne)
        </h3>
        <EChart option={averageChartOption} className="h-52 w-full" />
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-3">
          Success Rate Progression (%)
        </h3>
        <EChart option={successRateChartOption} className="h-52 w-full" />
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-3">
          High Run (Série)
        </h3>
        <EChart option={highRunChartOption} className="h-52 w-full" />
      </div>
    </div>
  );
}

function DrillsStats({
  sessions,
  catalogStats,
}: {
  sessions: TrainingSession[];
  catalogStats: CatalogStats;
}) {
  const drillOptions = useMemo(() => {
    const ids = Array.from(new Set(sessions.map((s) => s.drillId)));
    return ids
      .map((id) => ({
        id,
        name: catalogStats.drillLookup.get(id)?.drill.name ?? id,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [sessions, catalogStats]);

  const [selectedDrillId, setSelectedDrillId] = useState<string>(
    drillOptions[0]?.id ?? ""
  );

  useEffect(() => {
    if (
      drillOptions.length > 0 &&
      !drillOptions.some((o) => o.id === selectedDrillId)
    ) {
      setSelectedDrillId(drillOptions[0].id);
    }
  }, [drillOptions, selectedDrillId]);

  const selectedDrill =
    catalogStats.drillLookup.get(selectedDrillId)?.drill ?? null;

  const filteredSessions = useMemo(
    () => sessions.filter((s) => s.drillId === selectedDrillId),
    [sessions, selectedDrillId]
  );

  const analytics = useMemo(
    () => computeDrillAnalytics(filteredSessions, selectedDrill),
    [filteredSessions, selectedDrill]
  );

  const progressionOption = useMemo<CaromChartOption>(() => {
    const xData = analytics.series.map((p) => String(p.index));
    return {
      grid: BASE_GRID,
      tooltip: {
        trigger: "axis",
        confine: true,
        formatter: (params: unknown) => {
          const item = Array.isArray(params) ? params[0] : params;
          const idx = (item as { dataIndex?: number })?.dataIndex ?? 0;
          const pt = analytics.series[idx];
          if (!pt) return "";
          if (analytics.isSuccessRate) {
            return `<strong>${pt.date}</strong><br/>Success: <b>${pt.value}%</b> (${pt.score}/${pt.attempts ?? "?"})`;
          }
          return `<strong>${pt.date}</strong><br/>Score: <b>${pt.value}</b>`;
        },
      },
      xAxis: {
        type: "category",
        data: xData,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#94A3B8", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: analytics.isSuccessRate ? 100 : undefined,
        splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
        axisLabel: {
          color: "#94A3B8",
          fontSize: 10,
          formatter: analytics.isSuccessRate ? "{value}%" : "{value}",
        },
      },
      series: [
        {
          name: analytics.isSuccessRate ? "Success Rate" : "Score",
          type: "line",
          smooth: true,
          showSymbol: analytics.series.length <= 15,
          symbolSize: 6,
          lineStyle: { color: "#9333EA", width: 3 },
          itemStyle: { color: "#9333EA" },
          data: analytics.series.map((p) => p.value),
        },
      ],
    };
  }, [analytics]);

  if (sessions.length === 0) {
    return (
      <div className="text-center p-8 bg-white rounded-2xl border border-dashed border-slate-200">
        <BarChart2 className="w-12 h-12 mx-auto mb-3 opacity-20" />
        <p className="text-sm text-slate-500">
          No drill sessions recorded yet. Complete training sessions to track
          progression here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">
          Select Drill
        </label>
        <select
          value={selectedDrillId}
          onChange={(e) => setSelectedDrillId(e.target.value)}
          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {drillOptions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col items-center justify-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1 text-center">
            {analytics.isSuccessRate ? "Avg Success Rate" : "Avg Score"}
          </div>
          <div className="text-2xl font-black text-purple-600">
            {analytics.avgLabel}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col items-center justify-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1 text-center">
            {analytics.isSuccessRate ? "Best Success Rate" : "Best Score"}
          </div>
          <div className="text-2xl font-black text-slate-800">
            {analytics.bestLabel}
          </div>
        </div>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-3">
          Progression Over Time
        </h3>
        <EChart option={progressionOption} className="h-52 w-full" />
      </div>
    </div>
  );
}

export function StatsView({ matches, sessions, catalogStats }: StatsViewProps) {
  const [tab, setTab] = useState<"matches" | "drills">("matches");

  return (
    <div className="flex-1 p-6 pb-28 overflow-y-auto bg-slate-50 animate-fade-in">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Analytics</h1>
        <p className="text-sm text-slate-500">
          Track your match and drill progression offline.
        </p>
        <div className="flex gap-2 mt-4 bg-slate-200 p-1 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setTab("matches")}
            className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-colors ${
              tab === "matches"
                ? "bg-white text-slate-800 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Matches
          </button>
          <button
            type="button"
            onClick={() => setTab("drills")}
            className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-colors ${
              tab === "drills"
                ? "bg-white text-slate-800 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Drills
          </button>
        </div>
      </header>
      {tab === "matches" ? (
        <MatchesStats matches={matches} />
      ) : (
        <DrillsStats sessions={sessions} catalogStats={catalogStats} />
      )}
    </div>
  );
}
