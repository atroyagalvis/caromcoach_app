import {
  ChevronRight,
  Clock,
  History,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import type {
  DrillRecommendation,
  RecommendationTag,
  TrainingSession,
} from "../types.ts";
import type { CatalogStats } from "../lib/stats.ts";

interface DashboardProps {
  history: TrainingSession[];
  catalogStats: CatalogStats;
  recommendations: DrillRecommendation[];
  totalDrills: number;
  onStartTraining: (skillId: string, drillId: string) => void;
}

const TAG_STYLES: Record<RecommendationTag, { label: string; cls: string }> = {
  progression: {
    label: "Progression",
    cls: "bg-blue-50 text-blue-700",
  },
  retry: {
    label: "Retry",
    cls: "bg-amber-50 text-amber-700",
  },
  explore: {
    label: "New Drill",
    cls: "bg-indigo-50 text-indigo-700",
  },
  maintenance: {
    label: "Maintenance",
    cls: "bg-emerald-50 text-emerald-700",
  },
};

export function Dashboard({
  history,
  catalogStats,
  recommendations,
  totalDrills,
  onStartTraining,
}: DashboardProps) {
  const hours = Math.floor(catalogStats.totalPracticeSeconds / 3600);
  const minutes = Math.floor((catalogStats.totalPracticeSeconds % 3600) / 60);

  return (
    <div className="flex-1 overflow-y-auto p-6 pb-28 space-y-8 animate-fade-in">
      <header className="flex justify-between items-start">
        <div>
          <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            CaromCoach · Local
          </h2>
          <h1 className="text-2xl font-bold text-slate-900">Training Hub</h1>
        </div>
        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full">
          Offline Ready
        </span>
      </header>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-slate-900 rounded-3xl p-5 text-white">
          <Clock className="w-6 h-6 text-blue-400 mb-3" />
          <div className="text-2xl font-bold leading-tight">
            {hours}h {minutes}m
          </div>
          <div className="text-xs text-slate-400 mt-1 uppercase font-semibold">
            Total Practice
          </div>
        </div>
        <div className="bg-white border border-slate-100 rounded-3xl p-5 shadow-sm">
          <Trophy className="w-6 h-6 text-yellow-500 mb-3" />
          <div className="text-2xl font-bold leading-tight">
            {history.length}
          </div>
          <div className="text-xs text-slate-500 mt-1 uppercase font-semibold">
            Sessions
          </div>
        </div>
      </div>

      <section>
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-bold text-lg text-slate-900">Next Up</h3>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full uppercase">
            <Sparkles className="w-3 h-3" />
            Smart Coach
          </span>
        </div>
        <div className="space-y-3">
          {recommendations.length > 0 ? (
            recommendations.map((rec) => {
              const badge = TAG_STYLES[rec.tag];
              return (
                <button
                  key={rec.drillId}
                  type="button"
                  onClick={() => onStartTraining(rec.skillId, rec.drillId)}
                  className="w-full text-left bg-white border border-slate-100 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm hover:bg-slate-50 active:scale-[0.99] transition"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-lg flex-shrink-0">
                      {rec.skillIcon || <Target className="w-5 h-5 text-blue-600" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-semibold text-sm text-slate-900 truncate">
                          {rec.drillName}
                        </h4>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                        {rec.durationMinutes} min · {rec.reason}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300 flex-shrink-0" />
                </button>
              );
            })
          ) : (
            <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-6 text-center text-slate-500 text-sm">
              {totalDrills === 0
                ? "No drills in your local database yet. Once drills are created or imported, offline progression recommendations will appear here."
                : "Complete a session to start receiving tailored progression suggestions."}
            </div>
          )}
        </div>
      </section>

      <section>
        <h3 className="font-bold text-lg text-slate-900 mb-4">
          Recent Activity
        </h3>
        <div className="space-y-3">
          {history.length > 0 ? (
            history.slice(0, 5).map((s) => {
              const ref = catalogStats.drillLookup.get(s.drillId);
              const skill = ref?.skill;
              const drill = ref?.drill;
              const isSuccessRate = drill?.evaluationType === "success_rate";
              return (
                <div
                  key={s.id}
                  className="flex flex-col gap-2 p-4 rounded-2xl bg-white border border-slate-100 shadow-sm"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-xl flex-shrink-0">
                      {skill?.icon || (
                        <History className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-slate-800 truncate">
                        {drill?.name || "Recorded Drill"}
                      </div>
                      <div className="text-xs text-slate-500">
                        {Math.floor(s.durationSeconds / 60)}m{" "}
                        {s.durationSeconds % 60}s ·{" "}
                        {new Date(s.timestamp).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-sm font-bold text-blue-600">
                        {isSuccessRate && s.attempts
                          ? `${s.score}/${s.attempts}`
                          : s.score}
                      </div>
                      {isSuccessRate && s.attempts && s.attempts > 0 && (
                        <div className="text-[10px] font-bold text-slate-400">
                          {Math.round((s.score / s.attempts) * 100)}%
                        </div>
                      )}
                    </div>
                  </div>
                  {s.notes && (
                    <div className="mt-1 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl italic border border-slate-100">
                      "{s.notes}"
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <p className="text-sm text-slate-400 italic">
              No training sessions recorded yet.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
