import { useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  FileJson,
  HelpCircle,
  History,
  Sparkles,
  Target,
  Trash2,
  Trophy,
} from "lucide-react";
import type {
  ActiveSkillSession,
  DrillRecommendation,
  RecommendationTag,
  Skill,
  TrainingProgram,
  TrainingSession,
} from "../types.ts";
import type { CatalogStats } from "../lib/stats.ts";
import type { ProgramObjectivesProgress } from "../lib/programs.ts";
import { ProgramSwitcher } from "./ProgramSwitcher.tsx";

interface DashboardProps {
  history: TrainingSession[];
  catalogStats: CatalogStats;
  recommendations: DrillRecommendation[];
  totalDrills: number;
  activeSkillSession?: ActiveSkillSession | null;
  skills?: Skill[];
  programs?: TrainingProgram[];
  activeProgram?: TrainingProgram | null;
  programObjectives?: ProgramObjectivesProgress | null;
  onSelectProgram?: (programId: string | null) => Promise<void> | void;
  onManagePrograms?: () => void;
  onResumeSkillSession?: () => void;
  onStartTraining: (skillId: string, drillId: string) => void;
  onDeleteSession: (sessionId: string) => Promise<void> | void;
  onOpenTransfer: () => void;
  onOpenTutorial?: () => void;
  onGoToSkills: () => void;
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
  activeSkillSession,
  skills = [],
  programs = [],
  activeProgram = null,
  programObjectives = null,
  onSelectProgram,
  onManagePrograms,
  onResumeSkillSession,
  onStartTraining,
  onDeleteSession,
  onOpenTransfer,
  onOpenTutorial,
  onGoToSkills,
}: DashboardProps) {
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const activeSessionSkill = activeSkillSession
    ? skills.find((s) => s.id === activeSkillSession.skillId) ?? null
    : null;

  const hours = Math.floor(catalogStats.totalPracticeSeconds / 3600);
  const minutes = Math.floor((catalogStats.totalPracticeSeconds % 3600) / 60);

  async function handleConfirmDelete(sessionId: string) {
    setDeletingId(sessionId);
    try {
      await onDeleteSession(sessionId);
      setPendingDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 pb-28 space-y-8 animate-fade-in">
      <header className="flex justify-between items-start gap-2">
        <div>
          <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            CaromCoach
          </h2>
          <h1 className="text-2xl font-bold text-slate-900">Training Hub</h1>
        </div>
        <div className="flex items-center gap-2">
          {onOpenTutorial && (
            <button
              type="button"
              onClick={onOpenTutorial}
              className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
              aria-label="Open usage tutorial"
              title="How to use CaromCoach"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenTransfer}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
            aria-label="Backup and import data"
            title="Backup / Import"
          >
            <FileJson className="w-4 h-4" />
          </button>
        </div>
      </header>

      {onSelectProgram && (
        <ProgramSwitcher
          programs={programs}
          activeProgramId={activeProgram?.id ?? null}
          onSelectProgram={onSelectProgram}
          onManagePrograms={onManagePrograms}
        />
      )}

      {activeProgram && programObjectives && (
        <section className="bg-white border border-slate-200 rounded-3xl p-4 space-y-3 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                Program Objectives
              </div>
              <h3 className="font-bold text-sm text-slate-900 truncate">
                {activeProgram.name}
              </h3>
            </div>
            {activeProgram.discipline && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white flex-shrink-0">
                {activeProgram.discipline}
              </span>
            )}
          </div>

          {programObjectives.weeklyTargetMinutes !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-semibold">
                <span className="text-slate-500">Weekly Practice (7d)</span>
                <span className="text-slate-900 font-bold">
                  {programObjectives.weeklyPracticeMinutes} /{" "}
                  {programObjectives.weeklyTargetMinutes} min (
                  {programObjectives.weeklyProgressPct ?? 0}%)
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    (programObjectives.weeklyProgressPct ?? 0) >= 100
                      ? "bg-emerald-500"
                      : "bg-blue-600"
                  }`}
                  style={{
                    width: `${Math.min(100, programObjectives.weeklyProgressPct ?? 0)}%`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
              <div className="text-[9px] font-bold uppercase text-slate-400">
                Skills Goal
              </div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                {programObjectives.skillsOnTarget} /{" "}
                {programObjectives.skillsTotal}
              </div>
              <div className="text-[10px] text-slate-500">on target</div>
            </div>

            {programObjectives.targetMatchAverage !== null && (
              <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                <div className="text-[9px] font-bold uppercase text-slate-400">
                  Match Avg
                </div>
                <div className="flex items-center gap-1 text-sm font-bold text-slate-900 mt-0.5">
                  <span>
                    {programObjectives.recentMatchAverage !== null
                      ? programObjectives.recentMatchAverage.toFixed(2)
                      : "—"}
                  </span>
                  {programObjectives.matchAverageOnTarget && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  )}
                </div>
                <div className="text-[10px] text-slate-500">
                  goal {programObjectives.targetMatchAverage}
                </div>
              </div>
            )}

            {programObjectives.targetHighRun !== null && (
              <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                <div className="text-[9px] font-bold uppercase text-slate-400">
                  High Run
                </div>
                <div className="flex items-center gap-1 text-sm font-bold text-slate-900 mt-0.5">
                  <span>{programObjectives.bestHighRun ?? "—"}</span>
                  {programObjectives.highRunOnTarget && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  )}
                </div>
                <div className="text-[10px] text-slate-500">
                  goal {programObjectives.targetHighRun}
                </div>
              </div>
            )}
          </div>

          {activeProgram.goalNotes && (
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 italic">
              "{activeProgram.goalNotes}"
            </div>
          )}
        </section>
      )}

      {activeSkillSession && activeSessionSkill && onResumeSkillSession && (
        <button
          type="button"
          onClick={onResumeSkillSession}
          className="w-full text-left bg-blue-600 hover:bg-blue-700 text-white rounded-2xl p-4 flex items-center justify-between gap-3 shadow-md shadow-blue-600/20 active:scale-[0.99] transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-2xl">{activeSessionSkill.icon}</span>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                Active Skill Session
              </div>
              <div className="font-bold text-sm truncate">
                {activeSessionSkill.name} ·{" "}
                {activeSkillSession.completedLogs.length}{" "}
                {activeSkillSession.completedLogs.length === 1
                  ? "drill"
                  : "drills"}
              </div>
            </div>
          </div>
          <span className="text-xs font-bold bg-white/15 px-3 py-1.5 rounded-xl flex-shrink-0">
            Resume
          </span>
        </button>
      )}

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
                      {rec.skillIcon || (
                        <Target className="w-5 h-5 text-blue-600" />
                      )}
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
            <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-6 text-center text-slate-500 text-sm space-y-3">
              <p>
                {totalDrills === 0
                  ? "No active drills yet. Create skills & drills or import a syllabus to unlock Smart Coach recommendations."
                  : "Complete a session to start receiving tailored progression suggestions."}
              </p>
              {totalDrills === 0 && (
                <button
                  type="button"
                  onClick={onGoToSkills}
                  className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-sm"
                >
                  Open Skills Library
                </button>
              )}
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
            history.slice(0, 8).map((s) => {
              const ref = catalogStats.drillLookup.get(s.drillId);
              const skill = ref?.skill;
              const drill = ref?.drill;
              const isSuccessRate = drill?.evaluationType === "success_rate";
              const isConfirming = pendingDeleteId === s.id;
              return (
                <div
                  key={s.id}
                  className="flex flex-col gap-2 p-4 rounded-2xl bg-white border border-slate-100 shadow-sm"
                >
                  <div className="flex items-start gap-3">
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
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <div className="text-right">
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
                      {isConfirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === s.id}
                            onClick={() => handleConfirmDelete(s.id)}
                            className="px-2 py-1 text-[10px] font-bold bg-red-600 text-white rounded-lg"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className="px-2 py-1 text-[10px] font-bold bg-slate-100 text-slate-600 rounded-lg"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(s.id)}
                          className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          aria-label="Delete training session"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {s.errorCauses.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {s.errorCauses.map((cause) => (
                        <span
                          key={cause}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-100"
                        >
                          {cause}
                        </span>
                      ))}
                    </div>
                  )}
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
