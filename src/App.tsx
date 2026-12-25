import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import type { MatchRecord, Skill, TrainingSession } from "./types.ts";
import {
  deleteTrainingSession,
  getMatches,
  getSkillsWithDrills,
  getTrainingSessions,
  initDatabase,
} from "./db/repository.ts";
import { computeCatalogStats, drillHasModality } from "./lib/stats.ts";
import { getOfflineRecommendations } from "./lib/recommendations.ts";
import { Navbar, type AppView } from "./components/Navbar.tsx";
import { Dashboard } from "./components/Dashboard.tsx";
import { TrainingSessionView } from "./components/TrainingSessionView.tsx";
import { SkillListView } from "./components/SkillListView.tsx";
import { MatchesView } from "./components/MatchesView.tsx";
import { DataTransferModal } from "./components/DataTransferModal.tsx";

const StatsView = lazy(() =>
  import("./components/StatsView.tsx").then((m) => ({ default: m.StatsView }))
);

export default function App() {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [view, setView] = useState<AppView>("dashboard");
  const [showTransferModal, setShowTransferModal] = useState(false);

  const [skills, setSkills] = useState<Skill[]>([]);
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [initialTraining, setInitialTraining] = useState<{
    skillId: string;
    drillId: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    const [loadedSkills, loadedSessions, loadedMatches] = await Promise.all([
      getSkillsWithDrills(),
      getTrainingSessions(),
      getMatches(),
    ]);
    setSkills(loadedSkills);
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
        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Could not open local SQLite database. Make sure CaromCoach is running inside Tauri."
        );
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  const refreshSkills = useCallback(async () => {
    const [loadedSkills, loadedSessions] = await Promise.all([
      getSkillsWithDrills(),
      getTrainingSessions(),
    ]);
    setSkills(loadedSkills);
    setSessions(loadedSessions);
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

  const catalogStats = useMemo(
    () => computeCatalogStats(skills, sessions),
    [skills, sessions]
  );

  const totalEligibleDrills = useMemo(() => {
    let total = 0;
    for (const s of skills) {
      if (s.archivedAt !== null) continue;
      for (const d of s.drills) {
        if (d.archivedAt === null && drillHasModality(d)) {
          total += 1;
        }
      }
    }
    return total;
  }, [skills]);

  const recommendations = useMemo(
    () => getOfflineRecommendations(skills, sessions, { count: 3 }),
    [skills, sessions]
  );

  if (status === "loading") {
    return (
      <div className="h-[100dvh] bg-slate-950 flex flex-col items-center justify-center gap-4 text-white">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs uppercase tracking-widest text-slate-400">
          Opening local database...
        </p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="mobile-container p-6 justify-center">
        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 space-y-3 text-center">
          <h1 className="text-lg font-bold text-red-900">
            Local Database Unavailable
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
            onStartTraining={(skillId, drillId) => {
              setInitialTraining({ skillId, drillId });
              setView("training");
            }}
            onDeleteSession={handleDeleteSession}
            onOpenTransfer={() => setShowTransferModal(true)}
            onGoToSkills={() => setView("skills")}
          />
        )}
        {view === "training" && (
          <TrainingSessionView
            skills={skills}
            sessions={sessions}
            catalogStats={catalogStats}
            initialSkillId={initialTraining?.skillId}
            initialDrillId={initialTraining?.drillId}
            onComplete={async () => {
              setInitialTraining(null);
              await refreshSessions();
              setView("dashboard");
            }}
            onGoToSkills={() => {
              setInitialTraining(null);
              setView("skills");
            }}
          />
        )}
        {view === "skills" && (
          <SkillListView
            skills={skills}
            catalogStats={catalogStats}
            onSkillsUpdated={refreshSkills}
            onOpenTransfer={() => setShowTransferModal(true)}
          />
        )}
        {view === "matches" && (
          <MatchesView matches={matches} onMatchesChanged={refreshMatches} />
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
              matches={matches}
              sessions={sessions}
              onStartTraining={(skillId, drillId) => {
                setInitialTraining({ skillId, drillId });
                setView("training");
              }}
            />
          </Suspense>
        )}
      </div>

      {showTransferModal && (
        <DataTransferModal
          skills={skills}
          sessions={sessions}
          matches={matches}
          onClose={() => setShowTransferModal(false)}
          onImported={loadAll}
        />
      )}

      <Navbar
        active={view}
        onChange={(next) => {
          setView(next);
          setInitialTraining(null);
        }}
      />
    </div>
  );
}
