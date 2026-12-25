import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  Search,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import {
  ERROR_CAUSES,
  GAME_MODALITIES,
  type DrillRecommendation,
  type ErrorCause,
  type Skill,
  type TrainingSession,
} from "../types.ts";
import {
  drillHasModality,
  drillMatchesModality,
  type CatalogStats,
} from "../lib/stats.ts";
import { getOfflineRecommendations } from "../lib/recommendations.ts";
import {
  addTrainingSession,
  getDrillInstructionImage,
} from "../db/repository.ts";

interface TrainingSessionViewProps {
  skills: Skill[];
  sessions: TrainingSession[];
  catalogStats: CatalogStats;
  initialSkillId?: string;
  initialDrillId?: string;
  onComplete: () => Promise<void> | void;
  onGoToSkills: () => void;
}

type SortMode = "default" | "success_rate_desc" | "success_rate_asc" | "recent";

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function TrainingSessionView({
  skills,
  sessions,
  catalogStats,
  initialSkillId,
  initialDrillId,
  onComplete,
  onGoToSkills,
}: TrainingSessionViewProps) {
  const [selectedModality, setSelectedModality] = useState<string>("ALL");
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(
    initialSkillId ?? null
  );
  const [selectedDrillId, setSelectedDrillId] = useState<string | null>(
    initialDrillId ?? null
  );
  const [isActive, setIsActive] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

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

  useEffect(() => {
    if (initialSkillId) setSelectedSkillId(initialSkillId);
    if (initialDrillId) setSelectedDrillId(initialDrillId);
  }, [initialSkillId, initialDrillId]);

  useEffect(() => {
    if (!isActive || isFinishing) return;
    const interval = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isActive, isFinishing]);

  const activeSkills = useMemo(
    () =>
      skills
        .filter((s) => s.archivedAt === null)
        .map((s) => ({
          ...s,
          drills: s.drills.filter((d) => d.archivedAt === null),
        })),
    [skills]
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

  const selectedSkill = useMemo(
    () => eligibleSkills.find((s) => s.id === selectedSkillId) ?? null,
    [eligibleSkills, selectedSkillId]
  );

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

  function handleSuggest() {
    const top = scopedRecommendations[0];
    if (!top) return;
    setSelectedSkillId(top.skillId);
    setSelectedDrillId(top.drillId);
    setSuggestionData(top);
    setSearchQuery("");
  }

  function resetSessionState() {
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

  async function handleFinish() {
    if (!selectedSkillId || !selectedDrillId || !activeDrill) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await addTrainingSession({
        skillId: selectedSkillId,
        drillId: selectedDrillId,
        durationSeconds: seconds,
        score,
        attempts:
          activeDrill.evaluationType === "success_rate" ? attempts : null,
        errorCauses,
        notes,
      });
      resetSessionState();
      await onComplete();
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to save training session."
      );
    } finally {
      setIsSaving(false);
    }
  }

  if (isActive && activeDrill) {
    if (isFinishing) {
      return (
        <div className="fixed inset-0 z-50 safe-fullscreen flex flex-col items-center justify-center p-6 bg-slate-950 text-white overflow-y-auto">
          <div className="w-full max-w-md bg-slate-900 rounded-3xl p-6 border border-slate-800 animate-pop-in">
            <h2 className="text-2xl font-bold mb-6 text-center">
              Session Summary
            </h2>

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
                onClick={handleFinish}
                disabled={isSaving}
                className="flex-1 px-4 py-4 bg-blue-600 rounded-2xl font-bold flex items-center justify-center active:scale-95 transition-transform disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save Session"}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="fixed inset-0 z-50 safe-fullscreen flex flex-col bg-slate-950 text-white overflow-hidden">
        <div className="p-4 flex-shrink-0 z-10 relative">
          <button
            type="button"
            onClick={resetSessionState}
            className="px-4 py-2 text-slate-400 font-bold hover:text-white transition-colors"
          >
            Cancel
          </button>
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
              Recording Session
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
                Complete Session
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 pb-28 space-y-5 flex flex-col overflow-y-auto animate-fade-in">
      <header className="flex justify-between items-start gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Start Training</h1>
          <p className="text-sm text-slate-500">
            Pick a drill to begin tracking your progress.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSuggest}
          disabled={scopedRecommendations.length === 0}
          className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-2 rounded-full text-xs font-bold shadow-md shadow-blue-500/25 active:scale-95 transition disabled:opacity-40 flex-shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Suggest Drill
        </button>
      </header>

      {activeSkills.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
          {modalityFilters.map((mod) => (
            <button
              key={mod}
              type="button"
              onClick={() => {
                setSelectedModality(mod);
                setSelectedSkillId(null);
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

      {suggestionData && selectedDrillId === suggestionData.drillId && (
        <div className="bg-indigo-50 border border-indigo-100 p-4 rounded-2xl text-indigo-900 shadow-sm animate-pop-in">
          <h3 className="font-bold text-sm flex items-center gap-2 mb-1">
            <Sparkles className="w-4 h-4 text-indigo-500" />
            Coach Suggested: {suggestionData.drillName}
          </h3>
          <p className="text-xs text-indigo-700">
            {suggestionData.durationMinutes} min · {suggestionData.reason}
          </p>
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
        <div className="space-y-4 flex-1 flex flex-col">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-bold text-slate-700">
                1. Select Skill
              </label>
              {!selectedSkillId && (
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
              )}
            </div>

            {selectedSkill ? (
              <div className="flex items-center justify-between p-3 bg-blue-50 border border-blue-200 rounded-xl shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="text-2xl">{selectedSkill.icon}</div>
                  <div className="font-bold text-slate-800">
                    {selectedSkill.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSkillId(null);
                    setSelectedDrillId(null);
                    setSearchQuery("");
                    setSuggestionData(null);
                  }}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 px-3 py-1.5 bg-white rounded-lg border border-blue-100 shadow-sm active:scale-95 transition-transform"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {sortedSkills.map((s) => {
                  const stats = catalogStats.skillStats.get(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedSkillId(s.id);
                        setSelectedDrillId(null);
                        setSearchQuery("");
                        setSuggestionData(null);
                      }}
                      className="p-3 rounded-xl border text-left flex items-start gap-2 transition-all border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm"
                    >
                      <div className="text-2xl flex-shrink-0">{s.icon}</div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-xs leading-tight text-slate-700 line-clamp-2 mb-1">
                          {s.name}
                        </div>
                        <div className="flex flex-wrap gap-1">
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
            )}
          </div>

          {selectedSkill && (
            <div className="flex-1 flex flex-col mt-2 animate-slide-up">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-bold text-slate-700">
                  2. Select Drill ({sortedDrills.length})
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
                  placeholder="Search drills..."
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
                          <div className="font-bold text-sm text-slate-900">
                            {d.name}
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
                                {new Date(
                                  stats.lastTrained
                                ).toLocaleDateString()}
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
                      : "No drills in this skill yet."}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {selectedDrillId && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 w-full max-w-md px-6 z-40 pointer-events-none animate-slide-up">
          <button
            type="button"
            onClick={() => setIsActive(true)}
            className="w-full py-4 bg-blue-600 text-white rounded-full font-bold flex items-center justify-center gap-3 transition-transform shadow-xl shadow-blue-600/30 active:scale-95 pointer-events-auto"
          >
            <Play className="w-5 h-5 fill-white" />
            Start Session
          </button>
        </div>
      )}
    </div>
  );
}
