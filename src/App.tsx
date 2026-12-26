import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import type {
  ActiveSkillSession,
  MatchRecord,
  Skill,
  TrainingProgram,
  TrainingSession,
} from "./types.ts";
import {
  deleteTrainingSession,
  getMatches,
  getSkillsWithDrills,
  getTrainingPrograms,
  getTrainingSessions,
  initDatabase,
  setActiveTrainingProgram,
} from "./db/repository.ts";
import { computeCatalogStats, drillHasModality } from "./lib/stats.ts";
import { getOfflineRecommendations } from "./lib/recommendations.ts";
import {
  computeProgramObjectivesProgress,
  projectSkillsForProgram,
} from "./lib/programs.ts";
import { Navbar, type AppView } from "./components/Navbar.tsx";
import { Dashboard } from "./components/Dashboard.tsx";
import { TrainingSessionView } from "./components/TrainingSessionView.tsx";
import { SkillListView } from "./components/SkillListView.tsx";
import { MatchesView } from "./components/MatchesView.tsx";
import { DataTransferModal } from "./components/DataTransferModal.tsx";
import {
  OnboardingTutorialModal,
  type TutorialCompletionAction,
} from "./components/OnboardingTutorialModal.tsx";
import {
  markTutorialSeen,
  shouldShowFirstTimeTutorial,
} from "./lib/tutorial.ts";

const StatsView = lazy(() =>
  import("./components/StatsView.tsx").then((m) => ({ default: m.StatsView }))
);

export default function App() {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [view, setView] = useState<AppView>("dashboard");
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferInitialTab, setTransferInitialTab] = useState<
    "export" | "import"
  >("export");
  const [tutorialState, setTutorialState] = useState<{
    open: boolean;
    isFirstRun: boolean;
  }>({ open: false, isFirstRun: false });

  const [skills, setSkills] = useState<Skill[]>([]);
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [skillsSubTab, setSkillsSubTab] = useState<"skills" | "programs">(
    "skills"
  );
  const [activeSkillSession, setActiveSkillSession] =
    useState<ActiveSkillSession | null>(null);
  const [initialDrillId, setInitialDrillId] = useState<string | null>(null);

  const startSkillSession = useCallback(
    (skillId: string): ActiveSkillSession => {
      if (activeSkillSession && activeSkillSession.skillId === skillId) {
        return activeSkillSession;
      }
      const next: ActiveSkillSession = {
        groupId: `grp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        skillId,
        startedAt: Date.now(),
        completedLogs: [],
      };
      setActiveSkillSession(next);
      return next;
    },
    [activeSkillSession]
  );

  const handleStartTraining = useCallback(
    (skillId: string, drillId?: string) => {
      startSkillSession(skillId);
      setInitialDrillId(drillId ?? null);
      setView("training");
    },
    [startSkillSession]
  );

  const loadAll = useCallback(async () => {
    const [loadedSkills, loadedPrograms, loadedSessions, loadedMatches] =
      await Promise.all([
        getSkillsWithDrills(),
        getTrainingPrograms(),
        getTrainingSessions(),
        getMatches(),
      ]);
    setSkills(loadedSkills);
    setPrograms(loadedPrograms);
    setSessions(loadedSessions);
    setMatches(loadedMatches);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        await initDatabase();
        if (cancelled) return;
        await loadAll();
        if (cancelled) return;
        if (shouldShowFirstTimeTutorial()) {
          setTutorialState({ open: true, isFirstRun: true });
        }
        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Could not load your training data. Please restart CaromCoach."
        );
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  const refreshSkills = useCallback(async () => {
    const [loadedSkills, loadedPrograms, loadedSessions] = await Promise.all([
      getSkillsWithDrills(),
      getTrainingPrograms(),
      getTrainingSessions(),
    ]);
    setSkills(loadedSkills);
    setPrograms(loadedPrograms);
    setSessions(loadedSessions);
  }, []);

  const refreshPrograms = useCallback(async () => {
    const loadedPrograms = await getTrainingPrograms();
    setPrograms(loadedPrograms);
  }, []);

  const handleSelectProgram = useCallback(
    async (programId: string | null) => {
      await setActiveTrainingProgram(programId);
      await refreshPrograms();
    },
    [refreshPrograms]
  );

  const handleManagePrograms = useCallback(() => {
    setSkillsSubTab("programs");
    setView("skills");
  }, []);

  const refreshSessions = useCallback(async () => {
    const loadedSessions = await getTrainingSessions();
    setSessions(loadedSessions);
  }, []);

  const refreshMatches = useCallback(async () => {
    const loadedMatches = await getMatches();
    setMatches(loadedMatches);
  }, []);

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      await deleteTrainingSession(sessionId);
      await refreshSessions();
    },
    [refreshSessions]
  );

  const handleOpenTransfer = useCallback((initialTab: "export" | "import" = "export") => {
    setTransferInitialTab(initialTab);
    setShowTransferModal(true);
  }, []);

  const handleOpenTutorial = useCallback(() => {
    setTutorialState({ open: true, isFirstRun: false });
  }, []);

  const handleCompleteTutorial = useCallback(
    (action: TutorialCompletionAction = "none") => {
      markTutorialSeen("completed");
      setTutorialState({ open: false, isFirstRun: false });
      if (action === "import_syllabus") {
        handleOpenTransfer("import");
      } else if (action === "open_skills") {
        setSkillsSubTab("skills");
        setView("skills");
      } else if (action === "open_programs") {
        setSkillsSubTab("programs");
        setView("skills");
      }
    },
    [handleOpenTransfer]
  );

  const handleSkipTutorial = useCallback(() => {
    setTutorialState((prev) => {
      if (prev.isFirstRun) {
        markTutorialSeen("skipped");
      }
      return { open: false, isFirstRun: false };
    });
  }, []);

  const activeProgram = useMemo(
    () => programs.find((p) => p.isActive && p.archivedAt === null) ?? null,
    [programs]
  );

  const programSkills = useMemo(
    () => projectSkillsForProgram(skills, activeProgram),
    [skills, activeProgram]
  );

  const catalogStats = useMemo(
    () => computeCatalogStats(skills, sessions),
    [skills, sessions]
  );

  const totalEligibleDrills = useMemo(() => {
    let total = 0;
    for (const s of programSkills) {
      if (s.archivedAt !== null) continue;
      for (const d of s.drills) {
        if (d.archivedAt === null && drillHasModality(d)) {
          total += 1;
        }
      }
    }
    return total;
  }, [programSkills]);

  const recommendations = useMemo(
    () =>
      getOfflineRecommendations(programSkills, sessions, {
        count: 3,
        modality: activeProgram?.discipline ?? null,
      }),
    [programSkills, sessions, activeProgram]
  );

  const programObjectives = useMemo(
    () =>
      activeProgram
        ? computeProgramObjectivesProgress(
            activeProgram,
            skills,
            sessions,
            matches
          )
        : null,
    [activeProgram, skills, sessions, matches]
  );

  if (status === "loading") {
    return (
      <div className="h-[100dvh] bg-slate-950 flex flex-col items-center justify-center gap-4 text-white">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs uppercase tracking-widest text-slate-400">
          Loading CaromCoach...
        </p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="mobile-container p-6 justify-center">
        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 space-y-3 text-center">
          <h1 className="text-lg font-bold text-red-900">
            Unable to Start CaromCoach
          </h1>
          <p className="text-sm text-red-700 leading-relaxed">{errorMessage}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 bg-red-600 text-white text-sm font-bold rounded-xl"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mobile-container overflow-hidden">
      <div className="flex-1 overflow-hidden flex flex-col">
        {view === "dashboard" && (
          <Dashboard
            history={sessions}
            catalogStats={catalogStats}
            recommendations={recommendations}
            totalDrills={totalEligibleDrills}
            activeSkillSession={activeSkillSession}
            skills={skills}
            programs={programs}
            activeProgram={activeProgram}
            programObjectives={programObjectives}
            onSelectProgram={handleSelectProgram}
            onManagePrograms={handleManagePrograms}
            onResumeSkillSession={() => setView("training")}
            onStartTraining={handleStartTraining}
            onDeleteSession={handleDeleteSession}
            onOpenTransfer={() => handleOpenTransfer("export")}
            onOpenTutorial={handleOpenTutorial}
            onGoToSkills={() => {
              setSkillsSubTab("skills");
              setView("skills");
            }}
          />
        )}
        {view === "training" && (
          <TrainingSessionView
            skills={skills}
            sessions={sessions}
            catalogStats={catalogStats}
            programs={programs}
            activeProgram={activeProgram}
            onSelectProgram={handleSelectProgram}
            onManagePrograms={handleManagePrograms}
            activeSkillSession={activeSkillSession}
            initialDrillId={initialDrillId}
            onStartSkillSession={startSkillSession}
            onDrillSaved={async (saved) => {
              setInitialDrillId(null);
              setActiveSkillSession((prev) =>
                prev
                  ? {
                      ...prev,
                      completedLogs: [...prev.completedLogs, saved],
                    }
                  : prev
              );
              await refreshSessions();
            }}
            onEndSkillSession={() => {
              setActiveSkillSession(null);
              setInitialDrillId(null);
              setView("dashboard");
            }}
            onCancelSkillSession={() => {
              setActiveSkillSession(null);
              setInitialDrillId(null);
            }}
            onGoToSkills={() => {
              setInitialDrillId(null);
              setSkillsSubTab("skills");
              setView("skills");
            }}
          />
        )}
        {view === "skills" && (
          <SkillListView
            skills={skills}
            programs={programs}
            activeProgramId={activeProgram?.id ?? null}
            initialSubTab={skillsSubTab}
            catalogStats={catalogStats}
            onSkillsUpdated={refreshSkills}
            onProgramsUpdated={refreshPrograms}
            onSelectProgram={handleSelectProgram}
            onOpenTransfer={() => handleOpenTransfer("export")}
          />
        )}
        {view === "matches" && (
          <MatchesView
            matches={matches}
            defaultModality={activeProgram?.discipline ?? null}
            onMatchesChanged={refreshMatches}
          />
        )}
        {view === "stats" && (
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center bg-slate-50 text-slate-400 text-sm">
                Loading analytics...
              </div>
            }
          >
            <StatsView
              skills={skills}
              programs={programs}
              activeProgram={activeProgram}
              onSelectProgram={handleSelectProgram}
              onManagePrograms={handleManagePrograms}
              matches={matches}
              sessions={sessions}
              onStartTraining={handleStartTraining}
            />
          </Suspense>
        )}
      </div>

      {showTransferModal && (
        <DataTransferModal
          skills={skills}
          programs={programs}
          sessions={sessions}
          matches={matches}
          initialTab={transferInitialTab}
          onClose={() => setShowTransferModal(false)}
          onImported={loadAll}
        />
      )}

      {tutorialState.open && (
        <OnboardingTutorialModal
          isFirstRun={tutorialState.isFirstRun}
          hasExistingDrills={totalEligibleDrills > 0}
          onComplete={handleCompleteTutorial}
          onSkip={handleSkipTutorial}
        />
      )}

      <Navbar
        active={view}
        onChange={(next) => {
          setView(next);
          if (next !== "training") {
            setInitialDrillId(null);
          }
        }}
      />
    </div>
  );
}
