import type {
  DrillSummary,
  MatchRecord,
  Skill,
  TrainingSession,
} from "../types.ts";

export interface DrillStats {
  sessionCount: number;
  successRate: number | null;
  lastTrained: number | null;
  bestScore: number | null;
}

export interface SkillStats {
  sessionCount: number;
  successRate: number | null;
  lastTrained: number | null;
  recentDurationSeconds: number;
}

export interface CatalogStats {
  drillStats: Map<string, DrillStats>;
  skillStats: Map<string, SkillStats>;
  drillLookup: Map<string, { skill: Skill; drill: DrillSummary }>;
  totalPracticeSeconds: number;
}

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Every drill must have at least one modality tag.
 * Drills missing modalities are ignored during training, filtering, and recommendations.
 */
export function drillHasModality(drill: Pick<DrillSummary, "modalities">): boolean {
  return Array.isArray(drill.modalities) && drill.modalities.length > 0;
}

export function drillMatchesModality(
  drill: Pick<DrillSummary, "modalities">,
  modality: string | null | undefined
): boolean {
  if (!drillHasModality(drill)) return false;
  if (!modality || modality === "ALL") return true;
  return drill.modalities.includes(modality);
}

export function skillHasMatchingDrill(
  skill: Skill,
  modality: string | null | undefined,
  options: { includeArchived?: boolean } = {}
): boolean {
  const includeArchived = options.includeArchived ?? false;
  if (!includeArchived && skill.archivedAt !== null) return false;
  const visibleDrills = skill.drills.filter(
    (d) => includeArchived || d.archivedAt === null
  );
  if (!modality || modality === "ALL") {
    return visibleDrills.some((d) => drillHasModality(d));
  }
  return visibleDrills.some((d) => drillMatchesModality(d, modality));
}

export function computeCatalogStats(
  skills: Skill[],
  sessions: TrainingSession[],
  now: number = Date.now()
): CatalogStats {
  const drillLookup = new Map<string, { skill: Skill; drill: DrillSummary }>();
  for (const skill of skills) {
    for (const drill of skill.drills) {
      drillLookup.set(drill.id, { skill, drill });
    }
  }

  const drillAcc = new Map<
    string,
    {
      count: number;
      scoreSum: number;
      attemptsSum: number;
      lastTrained: number | null;
      bestScore: number | null;
    }
  >();

  const skillAcc = new Map<
    string,
    {
      count: number;
      scoreSum: number;
      attemptsSum: number;
      lastTrained: number | null;
      recentDurationSeconds: number;
    }
  >();

  let totalPracticeSeconds = 0;
  const recentCutoff = now - FOURTEEN_DAYS_MS;

  for (const session of sessions) {
    totalPracticeSeconds += session.durationSeconds || 0;
    const ref = drillLookup.get(session.drillId);
    const drill = ref?.drill;
    const isSuccessRate = drill?.evaluationType === "success_rate";
    const attemptsForRate = isSuccessRate
      ? session.attempts ?? drill.attemptsPerSet ?? drill.targetValue ?? 0
      : 0;

    let d = drillAcc.get(session.drillId);
    if (!d) {
      d = {
        count: 0,
        scoreSum: 0,
        attemptsSum: 0,
        lastTrained: null,
        bestScore: null,
      };
      drillAcc.set(session.drillId, d);
    }
    d.count += 1;
    if (d.lastTrained === null || session.timestamp > d.lastTrained) {
      d.lastTrained = session.timestamp;
    }
    if (d.bestScore === null || session.score > d.bestScore) {
      d.bestScore = session.score;
    }
    if (isSuccessRate && attemptsForRate > 0) {
      d.scoreSum += session.score;
      d.attemptsSum += attemptsForRate;
    }

    let s = skillAcc.get(session.skillId);
    if (!s) {
      s = {
        count: 0,
        scoreSum: 0,
        attemptsSum: 0,
        lastTrained: null,
        recentDurationSeconds: 0,
      };
      skillAcc.set(session.skillId, s);
    }
    s.count += 1;
    if (s.lastTrained === null || session.timestamp > s.lastTrained) {
      s.lastTrained = session.timestamp;
    }
    if (session.timestamp >= recentCutoff) {
      s.recentDurationSeconds += session.durationSeconds || 0;
    }
    if (isSuccessRate && attemptsForRate > 0) {
      s.scoreSum += session.score;
      s.attemptsSum += attemptsForRate;
    }
  }

  const drillStats = new Map<string, DrillStats>();
  for (const [drillId, acc] of drillAcc) {
    drillStats.set(drillId, {
      sessionCount: acc.count,
      successRate: acc.attemptsSum > 0 ? acc.scoreSum / acc.attemptsSum : null,
      lastTrained: acc.lastTrained,
      bestScore: acc.bestScore,
    });
  }

  const skillStats = new Map<string, SkillStats>();
  for (const [skillId, acc] of skillAcc) {
    skillStats.set(skillId, {
      sessionCount: acc.count,
      successRate: acc.attemptsSum > 0 ? acc.scoreSum / acc.attemptsSum : null,
      lastTrained: acc.lastTrained,
      recentDurationSeconds: acc.recentDurationSeconds,
    });
  }

  return {
    drillStats,
    skillStats,
    drillLookup,
    totalPracticeSeconds,
  };
}

export interface MatchSeriesPoint {
  index: number;
  date: string;
  average: number;
  successRate: number;
  highRun: number;
  points: number;
  adversary: string;
  level: string;
}

export interface MatchAnalytics {
  overallAverage: string;
  bestAverage: number;
  overallSuccessRate: string;
  overallHighRun: number;
  series: MatchSeriesPoint[];
}

export function computeMatchAnalytics(
  matches: MatchRecord[],
  modality: string
): MatchAnalytics {
  const chronological = matches
    .filter((m) => (m.gameModality || "Libre") === modality)
    .slice()
    .sort((a, b) => a.timestamp - b.timestamp);

  const series: MatchSeriesPoint[] = chronological.map((m, idx) => {
    const denom = m.pointsScored + m.setsPlayed;
    const successRate =
      denom > 0 ? Number(((m.pointsScored / denom) * 100).toFixed(1)) : 0;
    const average =
      m.setsPlayed > 0
        ? Number((m.pointsScored / m.setsPlayed).toFixed(2))
        : 0;
    return {
      index: idx + 1,
      date: new Date(m.timestamp).toLocaleDateString(),
      average,
      successRate,
      highRun: m.highRun,
      points: m.pointsScored,
      adversary: m.adversaryName,
      level: m.adversaryLevel,
    };
  });

  const totalPoints = chronological.reduce((acc, m) => acc + m.pointsScored, 0);
  const totalSets = chronological.reduce((acc, m) => acc + m.setsPlayed, 0);
  const overallAverage =
    totalSets > 0 ? (totalPoints / totalSets).toFixed(2) : "0.00";
  const bestAverage =
    series.length > 0 ? Math.max(...series.map((p) => p.average)) : 0;
  const overallHighRun =
    chronological.length > 0
      ? Math.max(...chronological.map((m) => m.highRun))
      : 0;
  const overallSuccessRate =
    totalPoints + totalSets > 0
      ? `${((totalPoints / (totalPoints + totalSets)) * 100).toFixed(1)}%`
      : "0.0%";

  return {
    overallAverage,
    bestAverage,
    overallSuccessRate,
    overallHighRun,
    series,
  };
}

export interface DrillSeriesPoint {
  index: number;
  date: string;
  value: number;
  score: number;
  attempts: number | null;
}

export interface DrillAnalytics {
  isSuccessRate: boolean;
  avgLabel: string;
  bestLabel: string;
  series: DrillSeriesPoint[];
}

export function computeDrillAnalytics(
  sessions: TrainingSession[],
  drill: DrillSummary | null
): DrillAnalytics {
  const chronological = sessions
    .slice()
    .sort((a, b) => a.timestamp - b.timestamp);

  const isSuccessRate =
    drill !== null ? drill.evaluationType === "success_rate" : true;

  const series: DrillSeriesPoint[] = chronological.map((s, idx) => {
    const attempts =
      s.attempts ?? drill?.attemptsPerSet ?? drill?.targetValue ?? 0;
    const value = isSuccessRate
      ? attempts > 0
        ? Number(((s.score / attempts) * 100).toFixed(1))
        : 0
      : s.score;
    return {
      index: idx + 1,
      date: new Date(s.timestamp).toLocaleDateString(),
      value,
      score: s.score,
      attempts: s.attempts,
    };
  });

  if (isSuccessRate) {
    const totalScore = chronological.reduce((acc, s) => acc + s.score, 0);
    const totalAttempts = chronological.reduce(
      (acc, s) =>
        acc + (s.attempts ?? drill?.attemptsPerSet ?? drill?.targetValue ?? 0),
      0
    );
    const avgRate =
      totalAttempts > 0
        ? `${((totalScore / totalAttempts) * 100).toFixed(1)}%`
        : "0.0%";
    const bestRate =
      series.length > 0 ? `${Math.max(...series.map((p) => p.value))}%` : "0%";
    return {
      isSuccessRate: true,
      avgLabel: avgRate,
      bestLabel: bestRate,
      series,
    };
  }

  const avgScore =
    chronological.length > 0
      ? (
          chronological.reduce((acc, s) => acc + s.score, 0) /
          chronological.length
        ).toFixed(1)
      : "0.0";
  const bestScore =
    chronological.length > 0
      ? String(Math.max(...chronological.map((s) => s.score)))
      : "0";

  return {
    isSuccessRate: false,
    avgLabel: avgScore,
    bestLabel: bestScore,
    series,
  };
}
