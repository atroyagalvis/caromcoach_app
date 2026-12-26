import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ListChecks,
  LogOut,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import {
  ERROR_CAUSES,
  GAME_MODALITIES,
  type ActiveSkillSession,
  type DrillRecommendation,
  type ErrorCause,
  type RecommendationTag,
  type Skill,
  type TrainingProgram,
  type TrainingSession,
} from "../types.ts";
import {
  drillHasModality,
  drillMatchesModality,
  type CatalogStats,
} from "../lib/stats.ts";
import {
  getNextDrillForSkill,
  getOfflineRecommendations,
} from "../lib/recommendations.ts";
import {
  getSkillTargetMasteryThreshold,
  projectSkillsForProgram,
} from "../lib/programs.ts";
import {
  addTrainingSession,
  getDrillInstructionImage,
} from "../db/repository.ts";
import { ProgramSwitcher } from "./ProgramSwitcher.tsx";

interface TrainingSessionViewProps {
  skills: Skill[];
  sessions: TrainingSession[];
  catalogStats: CatalogStats;
  programs?: TrainingProgram[];
  activeProgram?: TrainingProgram | null;
  onSelectProgram?: (programId: string | null) => Promise<void> | void;
  onManagePrograms?: () => void;
  activeSkillSession: ActiveSkillSession | null;
  initialDrillId?: string | null;
  onStartSkillSession: (skillId: string) => ActiveSkillSession;
  onDrillSaved: (saved: TrainingSession) => Promise<void> | void;
  onEndSkillSession: () => void;
  onCancelSkillSession: () => void;
  onGoToSkills: () => void;
}

type SortMode = "default" | "success_rate_desc" | "success_rate_asc" | "recent";

const TAG_STYLES: Record<RecommendationTag, { label: string; cls: string }> = {
  progression: { label: "Progression", cls: "bg-blue-100 text-blue-700" },
  retry: { label: "Retry", cls: "bg-amber-100 text-amber-800" },
  explore: { label: "New Drill", cls: "bg-indigo-100 text-indigo-700" },
  maintenance: {
    label: "Maintenance",
    cls: "bg-emerald-100 text-emerald-700",
  },
};

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function TrainingSessionView({
  skills,
  sessions,
  catalogStats,
  programs = [],
  activeProgram = null,
  onSelectProgram,
  onManagePrograms,
  activeSkillSession,
  initialDrillId,
  onStartSkillSession,
  onDrillSaved,
  onEndSkillSession,
  onCancelSkillSession,
  onGoToSkills,
}: TrainingSessionViewProps) {
  const [selectedModality, setSelectedModality] = useState<string>("ALL");
  const [ignoreProgramFilter, setIgnoreProgramFilter] = useState(false);
  const [selectedDrillId, setSelectedDrillId] = useState<string | null>(
    initialDrillId ?? null
  );
  const [isActive, setIsActive] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [justSavedLog, setJustSavedLog] = useState<TrainingSession | null>(
    null
  );

  const [seconds, setSeconds] = useState(0);
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [errorCauses, setErrorCauses] = useState<ErrorCause[]>([]);
  const [notes, setNotes] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [skillSortBy, setSkillSortBy] = useState<SortMode>("default");
  const [drillSortBy, setDrillSortBy] = useState<SortMode>("default");
  const [suggestionData, setSuggestionData] =
    useState<DrillRecommendation | null>(null);

  const [instructionImage, setInstructionImage] = useState<string | null>(null);
  const [isImageZoomed, setIsImageZoomed] = useState(false);

  const selectedSkillId = activeSkillSession?.skillId ?? null;

  useEffect(() => {
    if (initialDrillId) {
      setSelectedDrillId(initialDrillId);
      setJustSavedLog(null);
    }
  }, [initialDrillId]);

  useEffect(() => {
    if (!isActive || isFinishing) return;
    const interval = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isActive, isFinishing]);

  useEffect(() => {
    setIgnoreProgramFilter(false);
    setSelectedModality("ALL");
  }, [activeProgram?.id]);

  const effectiveProgram = ignoreProgramFilter ? null : activeProgram;

  const baseSkills = useMemo(
    () => projectSkillsForProgram(skills, effectiveProgram),
    [skills, effectiveProgram]
  );

  const activeSkills = useMemo(
    () =>
      baseSkills
        .filter((s) => s.archivedAt === null)
        .map((s) => ({
          ...s,
          drills: s.drills.filter((d) => d.archivedAt === null),
        })),
    [baseSkills]
  );

  const untaggedDrillsCount = useMemo(() => {
    let count = 0;
    for (const s of activeSkills) {
      for (const d of s.drills) {
        if (!drillHasModality(d)) count += 1;
      }
    }
    return count;
  }, [activeSkills]);

  const modalityFilters = useMemo(() => {
    const set = new Set<string>(GAME_MODALITIES);
    for (const s of activeSkills) {
      for (const d of s.drills) {
        for (const m of d.modalities) set.add(m);
      }
    }
    return ["ALL", ...Array.from(set)];
  }, [activeSkills]);

  const scopedRecommendations = useMemo(
    () =>
      getOfflineRecommendations(activeSkills, sessions, {
        count: 3,
        modality: selectedModality === "ALL" ? null : selectedModality,
      }),
    [activeSkills, sessions, selectedModality]
  );

  const sessionDrillIds = useMemo(
    () => (activeSkillSession?.completedLogs ?? []).map((l) => l.drillId),
    [activeSkillSession]
  );

  const completedCountByDrill = useMemo(() => {
    const map = new Map<string, number>();
    for (const log of activeSkillSession?.completedLogs ?? []) {
      map.set(log.drillId, (map.get(log.drillId) ?? 0) + 1);
    }
    return map;
  }, [activeSkillSession]);

  const totalSessionSeconds = useMemo(
    () =>
      (activeSkillSession?.completedLogs ?? []).reduce(
        (sum, l) => sum + (l.durationSeconds || 0),
        0
      ),
    [activeSkillSession]
  );

  const effectiveModality =
    selectedModality !== "ALL"
      ? selectedModality
      : effectiveProgram?.discipline ?? null;

  // Ranked "Next Drill" recommendations strictly for the current session's skill
  const nextDrillsForSkill = useMemo(() => {
    if (!selectedSkillId) return [];
    const masteryThreshold = getSkillTargetMasteryThreshold(
      effectiveProgram,
      selectedSkillId
    );
    return getNextDrillForSkill(activeSkills, sessions, selectedSkillId, {
      count: 3,
      modality: effectiveModality,
      sessionDrillIds,
      masteryThreshold,
    });
  }, [
    activeSkills,
    sessions,
    selectedSkillId,
    effectiveModality,
    sessionDrillIds,
    effectiveProgram,
  ]);

  const primaryNextDrill = nextDrillsForSkill[0] ?? null;

  const activeDrill = useMemo(() => {
    if (!selectedDrillId) return null;
    return catalogStats.drillLookup.get(selectedDrillId)?.drill ?? null;
  }, [selectedDrillId, catalogStats]);

  useEffect(() => {
    let cancelled = false;
    if (!isActive || !activeDrill || !activeDrill.hasInstructionImage) {
      setInstructionImage(null);
      return;
    }
    getDrillInstructionImage(activeDrill.id)
      .then((img) => {
        if (!cancelled) setInstructionImage(img);
      })
      .catch(() => {
        if (!cancelled) setInstructionImage(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isActive, activeDrill]);

  // Only show skills that have at least one eligible (tagged & matching) active drill
  const eligibleSkills = useMemo(() => {
    return activeSkills
      .map((s) => ({
        ...s,
        drills: s.drills.filter((d) =>
          drillMatchesModality(d, selectedModality)
        ),
      }))
      .filter((s) => s.drills.length > 0);
  }, [activeSkills, selectedModality]);

  const sortedSkills = useMemo(() => {
    return eligibleSkills.slice().sort((a, b) => {
      if (skillSortBy === "default")
        return (b.priority || 0) - (a.priority || 0);
      const statsA = catalogStats.skillStats.get(a.id);
      const statsB = catalogStats.skillStats.get(b.id);
      if (skillSortBy === "recent") {
        return (statsB?.lastTrained ?? 0) - (statsA?.lastTrained ?? 0);
      }
      if (skillSortBy === "success_rate_desc") {
        return (statsB?.successRate ?? -1) - (statsA?.successRate ?? -1);
      }
      return (statsA?.successRate ?? 2) - (statsB?.successRate ?? 2);
    });
  }, [eligibleSkills, skillSortBy, catalogStats]);

  // Look up the active session's skill (falling back to full activeSkills if modality filter changed)
  const selectedSkill = useMemo(() => {
    if (!selectedSkillId) return null;
    return (
      eligibleSkills.find((s) => s.id === selectedSkillId) ??
      activeSkills.find((s) => s.id === selectedSkillId) ??
      null
    );
  }, [eligibleSkills, activeSkills, selectedSkillId]);

  const sortedDrills = useMemo(() => {
    const drills = selectedSkill?.drills ?? [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? drills.filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.description.toLowerCase().includes(q)
        )
      : drills;

    return filtered.slice().sort((a, b) => {
      if (drillSortBy === "default") return a.name.localeCompare(b.name);
      const statsA = catalogStats.drillStats.get(a.id);
      const statsB = catalogStats.drillStats.get(b.id);
      if (drillSortBy === "recent") {
        return (statsB?.lastTrained ?? 0) - (statsA?.lastTrained ?? 0);
      }
      if (drillSortBy === "success_rate_desc") {
        return (statsB?.successRate ?? -1) - (statsA?.successRate ?? -1);
      }
      return (statsA?.successRate ?? 2) - (statsB?.successRate ?? 2);
    });
  }, [selectedSkill, searchQuery, drillSortBy, catalogStats]);

  function handleSuggestGlobal() {
    const top = scopedRecommendations[0];
    if (!top) return;
    onStartSkillSession(top.skillId);
    setSelectedDrillId(top.drillId);
    setSuggestionData(top);
    setSearchQuery("");
    setJustSavedLog(null);
  }

  function resetDrillState() {
    setIsActive(false);
    setIsFinishing(false);
    setSeconds(0);
    setScore(0);
    setAttempts(0);
    setErrorCauses([]);
    setNotes("");
    setSaveError(null);
    setIsImageZoomed(false);
  }

  function handleLaunchDrill(drillId: string) {
    setSelectedDrillId(drillId);
    setJustSavedLog(null);
    setSeconds(0);
    setScore(0);
    setAttempts(0);
    setErrorCauses([]);
    setNotes("");
    setSaveError(null);
    setIsFinishing(false);
    setIsImageZoomed(false);
    setIsActive(true);
  }

  async function handleFinishDrill() {
    if (!selectedSkillId || !selectedDrillId || !activeDrill) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const saved = await addTrainingSession({
        skillId: selectedSkillId,
        drillId: selectedDrillId,
        sessionGroupId: activeSkillSession?.groupId ?? null,
        durationSeconds: seconds,
        score,
        attempts:
          activeDrill.evaluationType === "success_rate" ? attempts : null,
        errorCauses,
        notes,
      });
      await onDrillSaved(saved);
      resetDrillState();
      setJustSavedLog(saved);
      setSelectedDrillId(null);
      setSuggestionData(null);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to save drill result."
      );
    } finally {
      setIsSaving(false);
    }
  }

  function handleLeaveSession() {
    resetDrillState();
    setSelectedDrillId(null);
    setJustSavedLog(null);
    setSearchQuery("");
    setSuggestionData(null);
    if ((activeSkillSession?.completedLogs.length ?? 0) > 0) {
      onEndSkillSession();
    } else {
      onCancelSkillSession();
    }
  }

  // -------------------------------------------------------------------------
  // Full-screen Active Drill / Drill Summary Flow
  // -------------------------------------------------------------------------
  if (isActive && activeDrill) {
    if (isFinishing) {
      return (
        <div className="fixed inset-0 z-50 safe-fullscreen flex flex-col items-center justify-center p-6 bg-slate-950 text-white overflow-y-auto">
          <div className="w-full max-w-md bg-slate-900 rounded-3xl p-6 border border-slate-800 animate-pop-in">
            <div className="text-center mb-5">
              {selectedSkill && (
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-300 bg-blue-950/70 border border-blue-800/60 px-3 py-1 rounded-full mb-2">
                  <span>{selectedSkill.icon}</span>
                  <span>{selectedSkill.name}</span>
                </div>
              )}
              <h2 className="text-2xl font-bold">Drill Summary</h2>
            </div>

            {saveError && (
              <div className="mb-4 p-3 rounded-xl bg-red-950/70 border border-red-800 text-red-200 text-xs">
                {saveError}
              </div>
            )}

            <div className="space-y-3 mb-6">
              <div className="flex justify-between items-center bg-slate-800 p-4 rounded-xl">
                <span className="text-slate-400">Drill</span>
                <span className="font-semibold text-sm text-right truncate max-w-[60%]">
                  {activeDrill.name}
                </span>
              </div>
              <div className="flex justify-between items-center bg-slate-800 p-4 rounded-xl">
                <span className="text-slate-400">Duration</span>
                <span className="font-mono font-bold text-lg">
                  {formatTime(seconds)}
                </span>
              </div>
              <div className="flex justify-between items-center bg-slate-800 p-4 rounded-xl">
                <span className="text-slate-400">Score</span>
                <span className="font-bold text-lg">{score}</span>
              </div>
              {activeDrill.evaluationType === "success_rate" && (
                <div className="flex justify-between items-center bg-slate-800 p-4 rounded-xl">
                  <span className="text-slate-400">Attempts</span>
                  <span className="font-bold text-lg">{attempts}</span>
                </div>
              )}
            </div>

            <div className="space-y-2 mb-5">
              <label className="text-sm font-medium text-slate-400 block">
                Main Error Causes (optional)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {ERROR_CAUSES.map((cause) => {
                  const selected = errorCauses.includes(cause);
                  const subtitle =
                    cause === "Technique"
                      ? "Stroke / cueing"
                      : cause === "Conception"
                        ? "Decision / aim"
                        : "Focus / protocol";
                  return (
                    <button
                      key={cause}
                      type="button"
                      onClick={() =>
                        setErrorCauses((prev) =>
                          prev.includes(cause)
                            ? prev.filter((c) => c !== cause)
                            : [...prev, cause]
                        )
                      }
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        selected
                          ? "bg-amber-500/20 border-amber-400 text-amber-200"
                          : "bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      <div className="text-xs font-bold">{cause}</div>
                      <div className="text-[10px] opacity-75 mt-0.5">
                        {subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 mb-8">
              <label className="text-sm font-medium text-slate-400 block">
                Notes &amp; Feedback (optional)
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="How did it feel? Any specific mistakes?"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl p-4 text-sm text-white resize-none h-24 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setIsFinishing(false)}
                className="flex-1 px-4 py-4 bg-slate-800 rounded-2xl font-bold active:scale-95 transition-transform"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={handleFinishDrill}
                disabled={isSaving}
                className="flex-1 px-4 py-4 bg-blue-600 rounded-2xl font-bold flex items-center justify-center active:scale-95 transition-transform disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save Drill"}
              </button>
            </div>
          </div>
        </div>
      );
    }

    const drillNumber = (activeSkillSession?.completedLogs.length ?? 0) + 1;

    return (
      <div className="fixed inset-0 z-50 safe-fullscreen flex flex-col bg-slate-950 text-white overflow-hidden">
        <div className="p-4 flex-shrink-0 z-10 relative flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={resetDrillState}
            className="px-4 py-2 text-slate-400 font-bold hover:text-white transition-colors"
          >
            Back
          </button>
          {selectedSkill && (
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-full truncate max-w-[65%]">
              <span>{selectedSkill.icon}</span>
              <span className="truncate">{selectedSkill.name}</span>
              <span className="text-slate-500">· #{drillNumber}</span>
            </div>
          )}
        </div>

        {isImageZoomed && instructionImage && (
          <div
            className="fixed inset-0 z-50 safe-fullscreen flex items-center justify-center p-4 bg-slate-950/95 cursor-zoom-out"
            onClick={() => setIsImageZoomed(false)}
          >
            <img
              src={instructionImage}
              alt={activeDrill.name}
              className="w-full h-full object-contain"
            />
            <button
              type="button"
              onClick={() => setIsImageZoomed(false)}
              className="absolute top-6 right-6 bg-slate-800 p-2 rounded-full text-white hover:bg-slate-700"
              aria-label="Close zoom"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 pb-24 flex flex-col">
          <div className="text-center w-full max-w-lg mx-auto my-auto flex flex-col py-4 animate-pop-in">
            {instructionImage && (
              <div className="mb-6 flex justify-center">
                <img
                  src={instructionImage}
                  alt={activeDrill.name}
                  onClick={() => setIsImageZoomed(true)}
                  className="max-h-36 rounded-xl object-contain shadow-lg cursor-zoom-in hover:opacity-90 transition-opacity"
                />
              </div>
            )}
            <h2 className="text-2xl font-bold mb-2">{activeDrill.name}</h2>
            <div className="text-6xl font-mono mb-6 tabular-nums tracking-tighter">
              {formatTime(seconds)}
            </div>
            <div className="text-slate-400 mb-8 flex items-center justify-center gap-2 text-sm">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              Recording Drill
            </div>

            {activeDrill.evaluationType === "success_rate" && (
              <div className="flex flex-col gap-6 mb-10 w-full">
                <div className="text-center">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Current Score
                  </div>
                  <div className="text-5xl font-black">
                    {score}{" "}
                    <span className="text-3xl text-slate-600">
                      / {attempts}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setScore((s) => s + 1);
                      setAttempts((a) => a + 1);
                    }}
                    className="py-6 bg-emerald-600 hover:bg-emerald-500 rounded-2xl font-bold text-2xl transition-transform active:scale-95 shadow-lg shadow-emerald-500/20"
                  >
                    Success
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttempts((a) => a + 1)}
                    className="py-6 bg-slate-800 hover:bg-slate-700 rounded-2xl font-bold text-2xl transition-transform active:scale-95"
                  >
                    Missed
                  </button>
                </div>
                <div className="flex justify-center text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      if (score > 0 && attempts > 0) {
                        setScore((s) => s - 1);
                        setAttempts((a) => a - 1);
                      }
                    }}
                    className="text-slate-400 hover:text-white transition-colors"
                  >
                    Undo success
                  </button>
                  <span className="mx-4 text-slate-700">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (attempts > score) {
                        setAttempts((a) => a - 1);
                      }
                    }}
                    className="text-slate-400 hover:text-white transition-colors"
                  >
                    Undo miss
                  </button>
                </div>
              </div>
            )}

            {activeDrill.evaluationType === "streak" && (
              <div className="grid grid-cols-2 gap-4 mb-10">
                <div className="bg-slate-900 rounded-2xl p-6 border border-slate-800 flex flex-col items-center">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-4">
                    Current Streak
                  </label>
                  <div className="flex items-center justify-center gap-4">
                    <button
                      type="button"
                      onClick={() => setScore((s) => Math.max(0, s - 1))}
                      className="w-10 h-10 rounded-full border border-slate-700 flex items-center justify-center text-xl hover:bg-slate-800"
                    >
                      -
                    </button>
                    <div className="text-4xl font-bold w-14 text-center">
                      {score}
                    </div>
                    <button
                      type="button"
                      onClick={() => setScore((s) => s + 1)}
                      className="w-10 h-10 rounded-full border border-slate-700 flex items-center justify-center text-xl hover:bg-slate-800"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="bg-slate-900 rounded-2xl p-6 border border-slate-800 flex flex-col items-center justify-center">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Target Streak
                  </label>
                  <div className="text-3xl font-bold text-slate-400">
                    {activeDrill.targetValue}
                  </div>
                </div>
              </div>
            )}

            {activeDrill.evaluationType === "high_score" && (
              <div className="space-y-6 mb-10 max-w-xs mx-auto">
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                  High Score Target: {activeDrill.targetValue}
                </label>
                <div className="flex items-center justify-center gap-8">
                  <button
                    type="button"
                    onClick={() => setScore((s) => Math.max(0, s - 1))}
                    className="w-16 h-16 rounded-full border border-slate-700 flex items-center justify-center text-2xl hover:bg-slate-800"
                  >
                    -
                  </button>
                  <div className="text-6xl font-bold">{score}</div>
                  <button
                    type="button"
                    onClick={() => setScore((s) => s + 1)}
                    className="w-16 h-16 rounded-full border border-slate-700 flex items-center justify-center text-2xl hover:bg-slate-800"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-4 max-w-xs mx-auto w-full mt-2">
              <button
                type="button"
                onClick={() => setIsFinishing(true)}
                className="w-full py-4 bg-blue-600 rounded-2xl font-bold text-lg shadow-lg shadow-blue-500/20 active:scale-95 transition-transform"
              >
                Finish Drill
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Post-Drill "Next Step" Screen inside the Active Skill Session
  // -------------------------------------------------------------------------
  if (activeSkillSession && selectedSkill && justSavedLog) {
    const savedDrill = catalogStats.drillLookup.get(justSavedLog.drillId)?.drill;
    const isSavedSuccessRate = savedDrill?.evaluationType === "success_rate";
    const completedCount = activeSkillSession.completedLogs.length;
    const nextBadge = primaryNextDrill
      ? TAG_STYLES[primaryNextDrill.tag]
      : null;

    return (
      <div className="flex-1 p-6 pb-28 space-y-5 flex flex-col overflow-y-auto animate-fade-in">
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 space-y-3 animate-pop-in">
          <div className="flex items-center gap-2.5 text-emerald-800">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Drill Saved
              </div>
              <div className="font-bold text-base text-slate-900">
                {savedDrill?.name ?? "Completed Drill"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <div className="bg-white/80 rounded-xl p-2.5 text-center border border-emerald-100">
              <div className="text-[10px] font-bold uppercase text-slate-400">
                Score
              </div>
              <div className="font-bold text-sm text-slate-900">
                {isSavedSuccessRate && justSavedLog.attempts !== null
                  ? `${justSavedLog.score}/${justSavedLog.attempts}`
                  : justSavedLog.score}
              </div>
            </div>
            <div className="bg-white/80 rounded-xl p-2.5 text-center border border-emerald-100">
              <div className="text-[10px] font-bold uppercase text-slate-400">
                Duration
              </div>
              <div className="font-bold text-sm text-slate-900">
                {formatTime(justSavedLog.durationSeconds)}
              </div>
            </div>
            <div className="bg-white/80 rounded-xl p-2.5 text-center border border-emerald-100">
              <div className="text-[10px] font-bold uppercase text-slate-400">
                Session
              </div>
              <div className="font-bold text-sm text-blue-600">
                {completedCount} {completedCount === 1 ? "drill" : "drills"} ·{" "}
                {Math.max(1, Math.round(totalSessionSeconds / 60))}m
              </div>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 text-white rounded-3xl p-5 space-y-4 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xl">{selectedSkill.icon}</span>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                  Next Drill · {selectedSkill.name}
                </div>
                <h2 className="font-bold text-base truncate">
                  {primaryNextDrill
                    ? primaryNextDrill.drillName
                    : "No more drills available"}
                </h2>
              </div>
            </div>
            {nextBadge && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${nextBadge.cls}`}
              >
                {nextBadge.label}
              </span>
            )}
          </div>

          {primaryNextDrill ? (
            <>
              <p className="text-xs text-slate-300 leading-relaxed">
                {primaryNextDrill.durationMinutes} min ·{" "}
                {primaryNextDrill.reason}
              </p>
              <button
                type="button"
                onClick={() => handleLaunchDrill(primaryNextDrill.drillId)}
                className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 active:scale-[0.99] transition"
              >
                <Play className="w-4 h-4 fill-white" />
                Start Next Drill
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <p className="text-xs text-slate-400">
              All eligible drills for this skill have been completed.
            </p>
          )}
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => setJustSavedLog(null)}
            className="w-full py-3.5 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-xs active:scale-[0.99] transition"
          >
            <ListChecks className="w-4 h-4 text-blue-600" />
            Choose Another Drill in {selectedSkill.name}
          </button>

          <button
            type="button"
            onClick={handleLeaveSession}
            className="w-full py-3.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition"
          >
            <LogOut className="w-4 h-4" />
            End Skill Session
          </button>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Active Skill Session Hub (Scoped strictly to the active session's skill)
  // -------------------------------------------------------------------------
  if (activeSkillSession && selectedSkill) {
    const completedCount = activeSkillSession.completedLogs.length;
    const nextBadge = primaryNextDrill
      ? TAG_STYLES[primaryNextDrill.tag]
      : null;

    return (
      <div className="flex-1 p-6 pb-28 space-y-5 flex flex-col overflow-y-auto animate-fade-in">
        {/* Active Skill Session Header */}
        <div className="bg-slate-900 text-white rounded-3xl p-4 space-y-3 shadow-md">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-slate-800 flex items-center justify-center text-2xl flex-shrink-0">
                {selectedSkill.icon}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                  Skill Training Session
                </div>
                <h1 className="text-lg font-bold truncate">
                  {selectedSkill.name}
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLeaveSession}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 flex-shrink-0 transition-colors"
            >
              {completedCount > 0 ? (
                <>
                  <LogOut className="w-3.5 h-3.5" />
                  End
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Change Skill
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-300 border-t border-slate-800 pt-2.5">
            <span>
              <strong className="text-white">{completedCount}</strong>{" "}
              {completedCount === 1 ? "drill" : "drills"} completed
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <strong className="text-white">
                {formatTime(totalSessionSeconds)}
              </strong>{" "}
              elapsed
            </span>
          </div>
        </div>

        {/* Recommended Next Drill Card */}
        {primaryNextDrill && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 space-y-3 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                  Next Drill for {selectedSkill.name}
                </div>
                <div className="font-bold text-sm text-slate-900 mt-0.5">
                  {primaryNextDrill.drillName}
                </div>
                <p className="text-xs text-indigo-800/80 mt-0.5">
                  {primaryNextDrill.durationMinutes} min ·{" "}
                  {primaryNextDrill.reason}
                </p>
              </div>
              {nextBadge && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${nextBadge.cls}`}
                >
                  {nextBadge.label}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleLaunchDrill(primaryNextDrill.drillId)}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              Start Next Drill
            </button>
          </div>
        )}

        {suggestionData &&
          selectedDrillId === suggestionData.drillId &&
          suggestionData.drillId !== primaryNextDrill?.drillId && (
            <div className="bg-blue-50 border border-blue-100 p-3.5 rounded-2xl text-blue-900 text-xs">
              <span className="font-bold">Coach Pick:</span>{" "}
              {suggestionData.drillName} ({suggestionData.durationMinutes} min ·{" "}
              {suggestionData.reason})
            </div>
          )}

        {/* Current Skill Drills List */}
        <div className="flex-1 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <label className="block text-sm font-bold text-slate-700">
              Drills in {selectedSkill.name} ({sortedDrills.length})
            </label>
            <select
              className="text-xs border border-slate-200 bg-white rounded-lg p-1.5 text-slate-600 outline-none"
              value={drillSortBy}
              onChange={(e) => setDrillSortBy(e.target.value as SortMode)}
            >
              <option value="default">A-Z Name</option>
              <option value="recent">Recently Trained</option>
              <option value="success_rate_asc">Lowest Success</option>
              <option value="success_rate_desc">Highest Success</option>
            </select>
          </div>

          <div className="relative mb-3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search drills in this skill..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-sm focus:border-blue-500 outline-none transition-colors"
            />
          </div>

          <div className="space-y-2 pb-20">
            {sortedDrills.length > 0 ? (
              sortedDrills.map((d) => {
                const stats = catalogStats.drillStats.get(d.id);
                const isSelected = selectedDrillId === d.id;
                const doneCount = completedCountByDrill.get(d.id) ?? 0;
                const isRecommended = primaryNextDrill?.drillId === d.id;

                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setSelectedDrillId(d.id);
                      if (suggestionData?.drillId !== d.id) {
                        setSuggestionData(null);
                      }
                    }}
                    className={`w-full p-4 rounded-xl border text-left flex items-start justify-between transition-all ${
                      isSelected
                        ? "border-blue-600 bg-white shadow-md ring-1 ring-blue-600"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="pr-4 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-slate-900">
                          {d.name}
                        </span>
                        {isRecommended && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md font-bold uppercase bg-indigo-100 text-indigo-700">
                            Next
                          </span>
                        )}
                        {doneCount > 0 && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md font-bold bg-emerald-100 text-emerald-700">
                            Done{doneCount > 1 ? ` ×${doneCount}` : ""}
                          </span>
                        )}
                      </div>
                      {d.description && (
                        <div className="text-xs text-slate-500 mt-1 line-clamp-1">
                          {d.description}
                        </div>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span
                          className={`text-[9px] px-2 py-0.5 rounded-md font-bold uppercase ${
                            d.difficulty === "Beginner"
                              ? "bg-green-50 text-green-700 border border-green-100"
                              : d.difficulty === "Intermediate"
                                ? "bg-orange-50 text-orange-700 border border-orange-100"
                                : "bg-red-50 text-red-700 border border-red-100"
                          }`}
                        >
                          {d.difficulty}
                        </span>
                        {d.modalities.map((m) => (
                          <span
                            key={m}
                            className="text-[9px] px-2 py-0.5 rounded-md font-semibold bg-slate-100 text-slate-600"
                          >
                            {m}
                          </span>
                        ))}
                        {stats?.successRate !== null &&
                          stats?.successRate !== undefined && (
                            <span className="text-[9px] px-2 py-0.5 rounded-md font-bold bg-blue-50 text-blue-700 border border-blue-100">
                              {Math.round(stats.successRate * 100)}% Success
                            </span>
                          )}
                        {stats?.lastTrained && (
                          <span className="text-[9px] px-2 py-0.5 rounded-md font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            Trained{" "}
                            {new Date(stats.lastTrained).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                    <div
                      className={`mt-1 flex-shrink-0 w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                        isSelected
                          ? "bg-blue-600 border-blue-600"
                          : "border-slate-300"
                      }`}
                    >
                      {isSelected && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                      )}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="text-center p-8 text-sm text-slate-400">
                {searchQuery
                  ? `No drills found matching "${searchQuery}"`
                  : "No eligible drills in this skill for the current filter."}
              </div>
            )}
          </div>
        </div>

        {selectedDrillId && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 w-full max-w-md px-6 z-40 pointer-events-none animate-slide-up">
            <button
              type="button"
              onClick={() => handleLaunchDrill(selectedDrillId)}
              className="w-full py-4 bg-blue-600 text-white rounded-full font-bold flex items-center justify-center gap-3 transition-transform shadow-xl shadow-blue-600/30 active:scale-95 pointer-events-auto"
            >
              <Play className="w-5 h-5 fill-white" />
              Start Drill
            </button>
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Start of Training: Pick a Skill to Begin a Skill Training Session
  // -------------------------------------------------------------------------
  return (
    <div className="flex-1 p-6 pb-28 space-y-5 flex flex-col overflow-y-auto animate-fade-in">
      <header className="flex justify-between items-start gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Start Training</h1>
          <p className="text-sm text-slate-500">
            Choose a skill to focus on for this training session.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSuggestGlobal}
          disabled={scopedRecommendations.length === 0}
          className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-2 rounded-full text-xs font-bold shadow-md shadow-blue-500/25 active:scale-95 transition disabled:opacity-40 flex-shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Suggest
        </button>
      </header>

      {onSelectProgram && (
        <div className="space-y-2">
          <ProgramSwitcher
            programs={programs}
            activeProgramId={activeProgram?.id ?? null}
            onSelectProgram={onSelectProgram}
            onManagePrograms={onManagePrograms}
          />
          {activeProgram && (
            <div className="flex items-center justify-between text-[11px] px-1">
              <span className="text-slate-500">
                {ignoreProgramFilter
                  ? "Showing all library skills"
                  : `Showing skills from ${activeProgram.name}`}
              </span>
              <button
                type="button"
                onClick={() => setIgnoreProgramFilter((v) => !v)}
                className="font-bold text-blue-600 hover:underline"
              >
                {ignoreProgramFilter
                  ? "Back to Program Skills"
                  : "Browse All Skills"}
              </button>
            </div>
          )}
        </div>
      )}

      {!effectiveProgram?.discipline && activeSkills.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
          {modalityFilters.map((mod) => (
            <button
              key={mod}
              type="button"
              onClick={() => {
                setSelectedModality(mod);
                setSelectedDrillId(null);
                setSuggestionData(null);
              }}
              className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                selectedModality === mod
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {mod === "ALL" ? "All Modalities" : mod}
            </button>
          ))}
        </div>
      )}

      {untaggedDrillsCount > 0 && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            {untaggedDrillsCount} drill(s) without a mandatory modality tag are
            ignored. Assign a modality in{" "}
            <button
              type="button"
              onClick={onGoToSkills}
              className="underline font-bold"
            >
              Skills
            </button>
            .
          </span>
        </div>
      )}

      {eligibleSkills.length === 0 ? (
        <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-8 text-center text-slate-500 space-y-3">
          <Target className="w-10 h-10 mx-auto text-slate-300" />
          <div className="space-y-1">
            <p className="font-semibold text-slate-700">
              {selectedModality === "ALL"
                ? "No active drills available yet"
                : `No drills tagged for ${selectedModality}`}
            </p>
            <p className="text-xs text-slate-500">
              {selectedModality === "ALL"
                ? "Create skills and drills or import a JSON syllabus in the Skills tab to start training."
                : "Switch the modality filter above or add drills with this modality in Skills."}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToSkills}
            className="px-4 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20"
          >
            Go to Skills Library
          </button>
        </div>
      ) : (
        <div className="space-y-3 flex-1 flex flex-col">
          <div className="flex items-center justify-between">
            <label className="block text-sm font-bold text-slate-700">
              Select Session Skill
            </label>
            <select
              className="text-xs border border-slate-200 bg-white rounded-lg p-1.5 text-slate-600 outline-none"
              value={skillSortBy}
              onChange={(e) => setSkillSortBy(e.target.value as SortMode)}
            >
              <option value="default">Default Priority</option>
              <option value="recent">Recently Trained</option>
              <option value="success_rate_asc">Lowest Success</option>
              <option value="success_rate_desc">Highest Success</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {sortedSkills.map((s) => {
              const stats = catalogStats.skillStats.get(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onStartSkillSession(s.id);
                    setSelectedDrillId(null);
                    setSearchQuery("");
                    setSuggestionData(null);
                    setJustSavedLog(null);
                  }}
                  className="p-3 rounded-xl border text-left flex items-start gap-2 transition-all border-slate-200 bg-white hover:border-blue-300 hover:shadow-sm active:scale-[0.99]"
                >
                  <div className="text-2xl flex-shrink-0">{s.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-xs leading-tight text-slate-700 line-clamp-2 mb-1">
                      {s.name}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <span className="text-[9px] px-1.5 py-0.5 rounded-md font-semibold bg-slate-100 text-slate-500">
                        {s.drills.length}{" "}
                        {s.drills.length === 1 ? "drill" : "drills"}
                      </span>
                      {stats?.successRate !== null &&
                        stats?.successRate !== undefined && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md font-bold bg-blue-50 text-blue-700">
                            {Math.round(stats.successRate * 100)}%
                          </span>
                        )}
                      {stats?.lastTrained && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-md font-bold bg-slate-100 text-slate-500 whitespace-nowrap">
                          {new Date(stats.lastTrained).toLocaleDateString(
                            undefined,
                            { month: "numeric", day: "numeric" }
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
