import type {
  MatchRecord,
  Skill,
  TrainingProgram,
  TrainingSession,
} from "../types.ts";
import { drillMatchesModality } from "./stats.ts";
import { buildDrillLookup, computeSessionMastery } from "./analytics.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TARGET_MASTERY_PCT = 85;

/**
 * Projects the global skills catalog through a TrainingProgram:
 * - Filters to only skills assigned to the program
 * - Overrides each skill's `priority` with its program-specific priority
 * - Filters each skill's drills to match `program.discipline` (when set)
 * - Orders skills by program priority DESC, then sortOrder ASC, then name ASC
 *
 * When `program` is null, returns `skills` unchanged ("All Skills" mode).
 */
export function projectSkillsForProgram(
  skills: Skill[],
  program: TrainingProgram | null
): Skill[] {
  if (!program) return skills;

  const assignmentBySkill = new Map(
    program.skills.map((item) => [item.skillId, item])
  );

  const projected: Array<{ skill: Skill; sortOrder: number }> = [];

  for (const skill of skills) {
    const assignment = assignmentBySkill.get(skill.id);
    if (!assignment) continue;

    const drills = program.discipline
      ? skill.drills.filter((d) =>
          drillMatchesModality(d, program.discipline)
        )
      : skill.drills;

    projected.push({
      skill: {
        ...skill,
        priority: Math.max(1, assignment.priority),
        drills,
      },
      sortOrder: assignment.sortOrder,
    });
  }

  projected.sort((a, b) => {
    if (b.skill.priority !== a.skill.priority) {
      return b.skill.priority - a.skill.priority;
    }
    if (a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder;
    }
    return a.skill.name.localeCompare(b.skill.name);
  });

  return projected.map((item) => item.skill);
}

/**
 * Returns the mastery threshold in [0.1, 1.0] for a skill inside a program.
 */
export function getSkillTargetMasteryThreshold(
  program: TrainingProgram | null,
  skillId: string
): number {
  if (!program) return DEFAULT_TARGET_MASTERY_PCT / 100;
  const assigned = program.skills.find((s) => s.skillId === skillId);
  if (
    assigned?.targetMasteryPct !== null &&
    assigned?.targetMasteryPct !== undefined &&
    Number.isFinite(assigned.targetMasteryPct)
  ) {
    return Math.max(10, Math.min(100, assigned.targetMasteryPct)) / 100;
  }
  return DEFAULT_TARGET_MASTERY_PCT / 100;
}

export interface ProgramSkillMasteryItem {
  skillId: string;
  skillName: string;
  icon: string;
  masteryPct: number | null;
  targetPct: number;
  onTarget: boolean;
}

export interface ProgramObjectivesProgress {
  weeklyPracticeMinutes: number;
  weeklyTargetMinutes: number | null;
  weeklyProgressPct: number | null;
  recentMatchAverage: number | null;
  targetMatchAverage: number | null;
  matchAverageOnTarget: boolean | null;
  bestHighRun: number | null;
  targetHighRun: number | null;
  highRunOnTarget: boolean | null;
  skillsTotal: number;
  skillsOnTarget: number;
  skillMasteryItems: ProgramSkillMasteryItem[];
  hasAnyNumericObjective: boolean;
}

/**
 * Computes live progress toward a Training Program's measurable objectives
 * (weekly minutes, discipline match average, high run, and per-skill mastery).
 */
export function computeProgramObjectivesProgress(
  program: TrainingProgram,
  allSkills: Skill[],
  sessions: TrainingSession[],
  matches: MatchRecord[],
  now: number = Date.now()
): ProgramObjectivesProgress {
  const projectedSkills = projectSkillsForProgram(allSkills, program).filter(
    (s) => s.archivedAt === null
  );
  const projectedSkillIds = new Set(projectedSkills.map((s) => s.id));
  const drillLookup = buildDrillLookup(projectedSkills);
  const assignmentMap = new Map(program.skills.map((a) => [a.skillId, a]));

  // 1. Weekly practice minutes (last 7 days across drills in this program)
  const weekCutoff = now - 7 * DAY_MS;
  let weeklySeconds = 0;
  const sessionsBySkill = new Map<string, TrainingSession[]>();

  for (const ses of sessions) {
    if (!projectedSkillIds.has(ses.skillId)) continue;
    if (!drillLookup.has(ses.drillId)) continue;

    if (ses.timestamp >= weekCutoff) {
      weeklySeconds += ses.durationSeconds || 0;
    }
    const list = sessionsBySkill.get(ses.skillId);
    if (list) list.push(ses);
    else sessionsBySkill.set(ses.skillId, [ses]);
  }

  const weeklyPracticeMinutes = Math.round(weeklySeconds / 60);
  const weeklyTargetMinutes = program.weeklyMinutesTarget;
  const weeklyProgressPct =
    weeklyTargetMinutes && weeklyTargetMinutes > 0
      ? Math.min(
          100,
          Math.round((weeklyPracticeMinutes / weeklyTargetMinutes) * 100)
        )
      : null;

  // 2. Match average (rolling last 5 matches) & best high run in program discipline
  const relevantMatches = matches
    .filter((m) =>
      program.discipline
        ? (m.gameModality || "Libre") === program.discipline
        : true
    )
    .slice()
    .sort((a, b) => b.timestamp - a.timestamp);

  let recentMatchAverage: number | null = null;
  if (relevantMatches.length > 0) {
    const recentSlice = relevantMatches.slice(0, 5);
    const totalPts = recentSlice.reduce((sum, m) => sum + m.pointsScored, 0);
    const totalInnings = recentSlice.reduce((sum, m) => sum + m.setsPlayed, 0);
    if (totalInnings > 0) {
      recentMatchAverage = Number((totalPts / totalInnings).toFixed(2));
    }
  }

  const bestHighRun =
    relevantMatches.length > 0
      ? Math.max(...relevantMatches.map((m) => m.highRun))
      : null;

  const targetMatchAverage = program.targetMatchAverage;
  const matchAverageOnTarget =
    targetMatchAverage !== null && recentMatchAverage !== null
      ? recentMatchAverage >= targetMatchAverage
      : null;

  const targetHighRun = program.targetHighRun;
  const highRunOnTarget =
    targetHighRun !== null && bestHighRun !== null
      ? bestHighRun >= targetHighRun
      : null;

  // 3. Per-skill weighted mastery vs. targetMasteryPct
  const skillMasteryItems: ProgramSkillMasteryItem[] = [];
  let skillsOnTarget = 0;

  for (const skill of projectedSkills) {
    const targetPct =
      assignmentMap.get(skill.id)?.targetMasteryPct ??
      DEFAULT_TARGET_MASTERY_PCT;
    const skillSessions = (sessionsBySkill.get(skill.id) ?? [])
      .slice()
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 8);

    let masteryPct: number | null = null;
    if (skillSessions.length > 0) {
      let wSum = 0;
      let wTot = 0;
      for (let i = 0; i < skillSessions.length; i++) {
        const ref = drillLookup.get(skillSessions[i].drillId);
        if (!ref) continue;
        const m = computeSessionMastery(skillSessions[i], ref.drill);
        const w = Math.pow(0.78, i);
        wSum += m * w;
        wTot += w;
      }
      if (wTot > 0) {
        masteryPct = Math.round((wSum / wTot) * 100);
      }
    }

    const onTarget = masteryPct !== null && masteryPct >= targetPct;
    if (onTarget) skillsOnTarget += 1;

    skillMasteryItems.push({
      skillId: skill.id,
      skillName: skill.name,
      icon: skill.icon,
      masteryPct,
      targetPct,
      onTarget,
    });
  }

  const hasAnyNumericObjective =
    weeklyTargetMinutes !== null ||
    targetMatchAverage !== null ||
    targetHighRun !== null ||
    projectedSkills.length > 0;

  return {
    weeklyPracticeMinutes,
    weeklyTargetMinutes,
    weeklyProgressPct,
    recentMatchAverage,
    targetMatchAverage,
    matchAverageOnTarget,
    bestHighRun,
    targetHighRun,
    highRunOnTarget,
    skillsTotal: projectedSkills.length,
    skillsOnTarget,
    skillMasteryItems,
    hasAnyNumericObjective,
  };
}
