import { useEffect, useRef, useState } from "react";
import {
  BarChart2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileJson,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Play,
  Sparkles,
  Swords,
  Target,
  Trophy,
  X,
} from "lucide-react";
import {
  TUTORIAL_STEPS,
  clampTutorialStep,
  type TutorialStepId,
  type TutorialTabKey,
} from "../lib/tutorial.ts";

export type TutorialCompletionAction =
  | "none"
  | "import_syllabus"
  | "open_skills"
  | "open_programs";

interface OnboardingTutorialModalProps {
  /** Whether this is the automatic first-run launch vs manually reopened. */
  isFirstRun: boolean;
  /** Number of existing drills, used to tailor final quick-start hints. */
  hasExistingDrills: boolean;
  onComplete: (action?: TutorialCompletionAction) => void;
  onSkip: () => void;
}

const MINI_TABS: Array<{
  key: TutorialTabKey;
  label: string;
  Icon: typeof LayoutDashboard;
}> = [
  { key: "dashboard", label: "Home", Icon: LayoutDashboard },
  { key: "training", label: "Train", Icon: Play },
  { key: "skills", label: "Skills", Icon: Target },
  { key: "matches", label: "Matches", Icon: Swords },
  { key: "stats", label: "Stats", Icon: BarChart2 },
];

function TutorialStepVisual({
  stepId,
  relatedTabs,
}: {
  stepId: TutorialStepId;
  relatedTabs: TutorialTabKey[];
}) {
  switch (stepId) {
    case "welcome":
      return (
        <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-blue-400">
                CaromCoach
              </div>
              <div className="text-base font-bold leading-tight mt-0.5">
                Train With Structure
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-xl">
              🎱
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {["Libre", "1 bande", "3 bandes", "Cadre 47/2"].map((mod) => (
              <span
                key={mod}
                className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-slate-200"
              >
                {mod}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-5 gap-1 pt-2 border-t border-white/10">
            {MINI_TABS.map(({ key, label, Icon }) => (
              <div
                key={key}
                className="flex flex-col items-center justify-center py-1.5 rounded-xl bg-white/5"
              >
                <Icon className="w-3.5 h-3.5 text-blue-400" />
                <span className="text-[9px] font-semibold text-slate-300 mt-0.5">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>
      );

    case "skills":
      return (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-base">
                  🎯
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    Technique gestuelle
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Priority 20 · 4 drills
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                78%
              </span>
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-800 truncate">
                  Rappel de long — 10 shots
                </div>
                <div className="flex items-center gap-1 mt-1">
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-900 text-white">
                    Libre
                  </span>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                    Target 7/10
                  </span>
                </div>
              </div>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 flex-shrink-0">
                Diagram
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between bg-white border border-dashed border-blue-200 rounded-xl px-3 py-2 text-[11px]">
            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
              <FileJson className="w-3.5 h-3.5 text-blue-600" />
              Import JSON Syllabus
            </span>
            <span className="text-[10px] font-bold text-blue-600">
              Merge / Backup
            </span>
          </div>
        </div>
      );

    case "programs":
      return (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
            <Layers className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
            <span className="text-[11px] font-bold text-slate-800 truncate flex-1">
              3 Bandes — Fondamentaux
            </span>
            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white">
              3 bandes
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-semibold">
                <span className="text-slate-500">Weekly Practice (7d)</span>
                <span className="text-slate-900 font-bold">135 / 180 min</span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full w-3/4 bg-blue-600 rounded-full" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <div className="bg-slate-50 rounded-lg p-2 border border-slate-100">
                <div className="text-[8px] font-bold uppercase text-slate-400">
                  Skills Goal
                </div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">
                  3 / 4
                </div>
              </div>
              <div className="bg-slate-50 rounded-lg p-2 border border-slate-100">
                <div className="text-[8px] font-bold uppercase text-slate-400">
                  Match Avg
                </div>
                <div className="text-xs font-bold text-slate-900 mt-0.5 flex items-center gap-1">
                  0.64
                  <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                </div>
              </div>
              <div className="bg-slate-50 rounded-lg p-2 border border-slate-100">
                <div className="text-[8px] font-bold uppercase text-slate-400">
                  High Run
                </div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">
                  5 / 6
                </div>
              </div>
            </div>
          </div>
        </div>
      );

    case "training":
      return (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                  <Sparkles className="w-2.5 h-2.5" />
                  Smart Coach
                </span>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">
                  Progression
                </span>
              </div>
              <div className="text-xs font-bold text-slate-900 mt-1 truncate">
                Prises d&apos;américaine — Série
              </div>
            </div>
            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-mono font-bold flex-shrink-0">
              <Clock className="w-3 h-3 text-blue-400" />
              04:20
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-[9px] font-bold uppercase text-slate-400">
                Error Causes
              </div>
              <div className="flex flex-wrap gap-1 mt-1">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                  Technique
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                  Conception
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                  Mental
                </span>
              </div>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="text-sm font-bold text-blue-600">8/10</div>
              <div className="text-[9px] font-bold text-emerald-600">
                80% hit
              </div>
            </div>
          </div>
        </div>
      );

    case "matches-stats":
      return (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                  Win
                </span>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                  Competition · 2.8m
                </span>
              </div>
              <div className="text-xs font-bold text-slate-900 mt-1 truncate">
                vs. Club Opponent · 3 bandes
              </div>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="text-sm font-bold text-slate-900">0.85</div>
              <div className="text-[9px] text-slate-500 font-semibold">
                HR 6 · 20 inn.
              </div>
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-xl p-3 flex items-end justify-between gap-3">
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider text-blue-400">
                Analytics
              </div>
              <div className="text-xs font-bold mt-0.5 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-yellow-400" />
                Mastery &amp; Trends
              </div>
            </div>
            <div className="flex items-end gap-1 h-8" aria-hidden="true">
              {[35, 52, 48, 68, 82, 95].map((pct, idx) => (
                <div
                  key={idx}
                  className={`w-2 rounded-t ${
                    idx === 5 ? "bg-emerald-400" : "bg-blue-500/80"
                  }`}
                  style={{ height: `${pct}%` }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            {MINI_TABS.filter((t) => relatedTabs.includes(t.key)).map(
              ({ key, label, Icon }) => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700"
                >
                  <Icon className="w-3 h-3" />
                  {label}
                </span>
              )
            )}
          </div>
        </div>
      );
  }
}

export function OnboardingTutorialModal({
  isFirstRun,
  hasExistingDrills,
  onComplete,
  onSkip,
}: OnboardingTutorialModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const touchStartXRef = useRef<number | null>(null);

  const totalSteps = TUTORIAL_STEPS.length;
  const safeIndex = clampTutorialStep(stepIndex, totalSteps);
  const step = TUTORIAL_STEPS[safeIndex];
  const isFirstStep = safeIndex === 0;
  const isLastStep = safeIndex === totalSteps - 1;

  function goToStep(next: number) {
    setStepIndex(clampTutorialStep(next, totalSteps));
  }

  function handleNext() {
    if (isLastStep) {
      onComplete("none");
    } else {
      goToStep(safeIndex + 1);
    }
  }

  function handleBack() {
    if (!isFirstStep) {
      goToStep(safeIndex - 1);
    }
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onSkip();
      } else if (e.key === "ArrowRight") {
        setStepIndex((prev) => clampTutorialStep(prev + 1, totalSteps));
      } else if (e.key === "ArrowLeft") {
        setStepIndex((prev) => clampTutorialStep(prev - 1, totalSteps));
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onSkip, totalSteps]);

  function handleTouchStart(e: React.TouchEvent) {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== "number") return;
    const deltaX = endX - startX;
    if (deltaX <= -48 && !isLastStep) {
      goToStep(safeIndex + 1);
    } else if (deltaX >= 48 && !isFirstStep) {
      goToStep(safeIndex - 1);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-step-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 safe-fullscreen bg-slate-900/60 backdrop-blur-sm animate-fade-in"
      onClick={onSkip}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl animate-pop-in"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Top bar: step indicator + skip/close */}
        <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">
              {step.badge}
            </span>
            <span className="text-xs font-semibold text-slate-400">
              {safeIndex + 1} / {totalSteps}
            </span>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
            aria-label={isFirstRun ? "Skip tutorial" : "Close tutorial"}
          >
            <span>{isFirstRun ? "Skip" : "Close"}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Progress bar */}
        <div className="px-5 pt-3">
          <div
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))`,
            }}
          >
            {TUTORIAL_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStep(idx)}
                aria-label={`Go to step ${idx + 1}: ${s.title}`}
                aria-current={idx === safeIndex ? "step" : undefined}
                className={`h-1.5 rounded-full transition-all ${
                  idx === safeIndex
                    ? "bg-blue-600"
                    : idx < safeIndex
                      ? "bg-blue-300"
                      : "bg-slate-200 hover:bg-slate-300"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Scrollable body */}
        <div
          key={step.id}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4 animate-slide-up"
        >
          <TutorialStepVisual
            stepId={step.id}
            relatedTabs={step.relatedTabs}
          />

          <div className="space-y-1.5">
            <h2
              id="tutorial-step-title"
              className="text-xl font-bold text-slate-900 leading-tight"
            >
              {step.title}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {step.subtitle}
            </p>
          </div>

          <div className="space-y-2">
            {step.highlights.map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-2.5 bg-slate-50 border border-slate-100 rounded-2xl p-3"
              >
                <CheckCircle2 className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">
                    {item.title}
                  </div>
                  <p className="text-xs text-slate-600 leading-snug mt-0.5">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-start gap-2 bg-blue-50/70 border border-blue-100 rounded-2xl px-3.5 py-2.5 text-xs text-blue-900">
            <Lightbulb className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
            <span className="leading-snug">{step.tip}</span>
          </div>

          {isLastStep && (
            <div className="space-y-2 pt-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Quick Start
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onComplete("import_syllabus")}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors"
                >
                  <FileJson className="w-3.5 h-3.5 text-blue-600" />
                  Import Syllabus
                </button>
                <button
                  type="button"
                  onClick={() => onComplete("open_skills")}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors"
                >
                  <Target className="w-3.5 h-3.5 text-blue-600" />
                  {hasExistingDrills ? "View Skills" : "Create Skill"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="px-5 py-4 border-t border-slate-100 bg-white flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBack}
            disabled={isFirstStep}
            className={`inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
              isFirstStep
                ? "text-slate-300 cursor-not-allowed"
                : "bg-slate-100 hover:bg-slate-200 text-slate-700"
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-md shadow-blue-600/20 active:scale-[0.99] transition"
          >
            <span>
              {isLastStep
                ? isFirstRun
                  ? "Get Started"
                  : "Done"
                : "Next"}
            </span>
            {!isLastStep && <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
