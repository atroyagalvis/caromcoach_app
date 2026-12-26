import { useEffect, useMemo, useState } from "react";
import {
  GAME_MODALITIES,
  type MatchRecord,
  type Skill,
  type TrainingProgram,
  type TrainingSession,
} from "../types.ts";
import {
  buildDrillLookup,
  computeCoachInsights,
  computeDrillMomentum,
  computeErrorCauseAnalytics,
  computeMatchContextBreakdown,
  computeMatchFormAnalytics,
  computePracticeCalendar,
  computePriorityCompliance,
  computeScoringProfile,
  computeSkillHealthMatrix,
  computeSkillRadar,
  computeTimeRepartition,
  filterMatchesByScope,
  filterSessionsByScope,
  type CoachInsight,
  type TimeframeKey,
} from "../lib/analytics.ts";
import { OverviewTab } from "./stats/OverviewTab.tsx";
import { SkillsDrillsTab } from "./stats/SkillsDrillsTab.tsx";
import { MatchesTab } from "./stats/MatchesTab.tsx";
import { projectSkillsForProgram } from "../lib/programs.ts";
import { ProgramSwitcher } from "./ProgramSwitcher.tsx";

interface StatsViewProps {
  skills: Skill[];
  programs?: TrainingProgram[];
  activeProgram?: TrainingProgram | null;
  onSelectProgram?: (programId: string | null) => Promise<void> | void;
  onManagePrograms?: () => void;
  matches: MatchRecord[];
  sessions: TrainingSession[];
  onStartTraining?: (skillId: string, drillId: string) => void;
}

type AnalyticsTab = "overview" | "drills" | "matches";

const TIMEFRAMES: Array<{ key: TimeframeKey; label: string }> = [
  { key: "30d", label: "30D" },
  { key: "90d", label: "90D" },
  { key: "180d", label: "6M" },
  { key: "all", label: "All" },
];

export function StatsView({
  skills,
  programs = [],
  activeProgram = null,
  onSelectProgram,
  onManagePrograms,
  matches,
  sessions,
  onStartTraining,
}: StatsViewProps) {
  const [tab, setTab] = useState<AnalyticsTab>("overview");
  const [timeframe, setTimeframe] = useState<TimeframeKey>("90d");
  const [modality, setModality] = useState<string>(
    activeProgram?.discipline ?? "ALL"
  );
  const [focusedDrillId, setFocusedDrillId] = useState<string | null>(null);
  const [focusedSkillId, setFocusedSkillId] = useState<string | null>(null);

  useEffect(() => {
    setModality(activeProgram?.discipline ?? "ALL");
  }, [activeProgram?.id, activeProgram?.discipline]);

  const scopedSkills = useMemo(
    () => projectSkillsForProgram(skills, activeProgram),
    [skills, activeProgram]
  );

  const modalityOptions = useMemo(() => {
    const set = new Set<string>(GAME_MODALITIES);
    for (const m of matches) {
      if (m.gameModality) set.add(m.gameModality);
    }
    for (const s of skills) {
      for (const d of s.drills) {
        for (const mod of d.modalities) set.add(mod);
      }
    }
    return ["ALL", ...Array.from(set)];
  }, [skills, matches]);

  const drillLookup = useMemo(
    () => buildDrillLookup(scopedSkills),
    [scopedSkills]
  );

  const scopedSkillIds = useMemo(
    () => new Set(scopedSkills.map((s) => s.id)),
    [scopedSkills]
  );

  const scopedSessions = useMemo(
    () =>
      activeProgram
        ? sessions.filter(
            (s) => scopedSkillIds.has(s.skillId) && drillLookup.has(s.drillId)
          )
        : sessions,
    [sessions, activeProgram, scopedSkillIds, drillLookup]
  );

  const sessionsInWindow = useMemo(
    () =>
      filterSessionsByScope(scopedSessions, drillLookup, timeframe, modality),
    [scopedSessions, drillLookup, timeframe, modality]
  );

  const sessionsAllTimeForModality = useMemo(
    () => filterSessionsByScope(scopedSessions, drillLookup, "all", modality),
    [scopedSessions, drillLookup, modality]
  );

  const matchesInWindow = useMemo(
    () => filterMatchesByScope(matches, timeframe, modality),
    [matches, timeframe, modality]
  );

  const calendar = useMemo(
    () =>
      computePracticeCalendar(
        sessionsAllTimeForModality,
        filterMatchesByScope(matches, "all", modality)
      ),
    [sessionsAllTimeForModality, matches, modality]
  );

  const priorityCompliance = useMemo(
    () => computePriorityCompliance(scopedSkills, sessionsInWindow, modality),
    [scopedSkills, sessionsInWindow, modality]
  );

  const timeRepartition = useMemo(
    () => computeTimeRepartition(scopedSkills, sessionsInWindow),
    [scopedSkills, sessionsInWindow]
  );

  const healthMatrix = useMemo(
    () => computeSkillHealthMatrix(scopedSkills, scopedSessions, modality),
    [scopedSkills, scopedSessions, modality]
  );

  const radar = useMemo(
    () =>
      computeSkillRadar(scopedSkills, scopedSessions, timeframe, modality),
    [scopedSkills, scopedSessions, timeframe, modality]
  );

  const errorCauses = useMemo(
    () => computeErrorCauseAnalytics(scopedSkills, sessionsInWindow),
    [scopedSkills, sessionsInWindow]
  );

  const drillMomentum = useMemo(
    () => computeDrillMomentum(scopedSkills, sessionsInWindow, modality),
    [scopedSkills, sessionsInWindow, modality]
  );

  const matchForm = useMemo(
    () =>
      computeMatchFormAnalytics(matchesInWindow, sessionsAllTimeForModality),
    [matchesInWindow, sessionsAllTimeForModality]
  );

  const matchContexts = useMemo(
    () => computeMatchContextBreakdown(matchesInWindow),
    [matchesInWindow]
  );

  const scoringProfile = useMemo(
    () => computeScoringProfile(matchesInWindow),
    [matchesInWindow]
  );

  const insights = useMemo(
    () =>
      computeCoachInsights({
        priorityCompliance,
        healthMatrix,
        drillMomentum,
        errorCauses,
        matchContexts,
      }),
    [
      priorityCompliance,
      healthMatrix,
      drillMomentum,
      errorCauses,
      matchContexts,
    ]
  );

  function handleInspectInsight(insight: CoachInsight) {
    if (insight.targetDrillId) setFocusedDrillId(insight.targetDrillId);
    if (insight.targetSkillId) setFocusedSkillId(insight.targetSkillId);
    if (insight.actionTab && insight.actionTab !== tab) {
      setTab(insight.actionTab);
    }
  }

  function handleSelectSkill(skillId: string) {
    setFocusedSkillId(skillId);
    setFocusedDrillId(null);
    setTab("drills");
  }

  return (
    <div className="flex-1 p-5 pb-28 overflow-y-auto bg-slate-50 animate-fade-in">
      <header className="mb-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Analytics</h1>
            <p className="text-xs text-slate-500">
              Progress tracking, priority balance &amp; bottleneck diagnostics.
            </p>
          </div>
          <div className="flex bg-slate-200/80 p-0.5 rounded-lg text-[11px] font-bold flex-shrink-0">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.key}
                type="button"
                onClick={() => setTimeframe(tf.key)}
                className={`px-2 py-1 rounded-md transition-colors ${
                  timeframe === tf.key
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>

        {onSelectProgram && (
          <ProgramSwitcher
            programs={programs}
            activeProgramId={activeProgram?.id ?? null}
            onSelectProgram={onSelectProgram}
            onManagePrograms={onManagePrograms}
          />
        )}

        {/* Modality filter pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 hide-scrollbar">
          {modalityOptions.map((mod) => (
            <button
              key={mod}
              type="button"
              onClick={() => setModality(mod)}
              className={`whitespace-nowrap px-3 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                modality === mod
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {mod === "ALL" ? "All Modalities" : mod}
            </button>
          ))}
        </div>

        {/* 3 Main Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-slate-200/80 p-1 rounded-xl">
          {(
            [
              ["overview", "Overview"],
              ["drills", "Skills & Drills"],
              ["matches", "Matches"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                tab === key
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {tab === "overview" && (
        <OverviewTab
          insights={insights}
          calendar={calendar}
          priorityCompliance={priorityCompliance}
          timeRepartition={timeRepartition}
          healthMatrix={healthMatrix}
          onInspectInsight={handleInspectInsight}
          onSelectSkill={handleSelectSkill}
        />
      )}

      {tab === "drills" && (
        <SkillsDrillsTab
          skills={scopedSkills}
          sessionsInWindow={sessionsInWindow}
          radar={radar}
          errorCauses={errorCauses}
          drillMomentum={drillMomentum}
          focusedDrillId={focusedDrillId}
          focusedSkillId={focusedSkillId}
          onStartTraining={onStartTraining}
        />
      )}

      {tab === "matches" && (
        <MatchesTab
          form={matchForm}
          contexts={matchContexts}
          scoringProfile={scoringProfile}
          targetMatchAverage={activeProgram?.targetMatchAverage ?? null}
          targetHighRun={activeProgram?.targetHighRun ?? null}
        />
      )}
    </div>
  );
}
