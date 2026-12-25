import {
  ERROR_CAUSES,
  MATCH_OUTCOMES,
  MATCH_TYPES,
  type Difficulty,
  type DrillSummary,
  type ErrorCause,
  type MatchOutcome,
  type MatchRecord,
  type MatchType,
  type Skill,
  type TrainingSession,
} from "../types.ts";
import { drillMatchesModality } from "./stats.ts";

export type TimeframeKey = "30d" | "90d" | "180d" | "all";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export const SKILL_PALETTE = [
  "#2563EB", // blue
  "#7C3AED", // violet
  "#059669", // emerald
  "#D97706", // amber
  "#E11D48", // rose
  "#0891B2", // cyan
  "#4F46E5", // indigo
  "#65A30D", // lime
  "#EA580C", // orange
  "#64748B", // slate
];

export function timeframeToDays(timeframe: TimeframeKey): number | null {
  switch (timeframe) {
    case "30d":
      return 30;
    case "90d":
      return 90;
    case "180d":
      return 180;
    case "all":
      return null;
  }
}

export function formatLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function startOfIsoWeek(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = (day + 6) % 7; // days since Monday
  d.setDate(d.getDate() - diff);
  return d.getTime();
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function buildDrillLookup(
  skills: Skill[]
): Map<string, { skill: Skill; drill: DrillSummary }> {
  const map = new Map<string, { skill: Skill; drill: DrillSummary }>();
  for (const skill of skills) {
    for (const drill of skill.drills) {
      map.set(drill.id, { skill, drill });
    }
  }
  return map;
}

/**
 * Normalizes any session's result against the drill's targetValue.
 * 1.0 = exactly hit target; > 1.0 = exceeded target.
 */
export function computeSessionTargetRatio(
  session: TrainingSession,
  drill: DrillSummary
): number {
  if (drill.evaluationType === "success_rate") {
    const attempts = Math.max(
      1,
      session.attempts ?? drill.attemptsPerSet ?? drill.targetValue ?? 1
    );
    const rawRate = session.score / attempts;
    const targetRate =
      drill.attemptsPerSet &&
      drill.attemptsPerSet > 0 &&
      drill.targetValue > 0 &&
      drill.targetValue <= drill.attemptsPerSet
        ? drill.targetValue / drill.attemptsPerSet
        : 1;
    return targetRate > 0 ? Math.max(0, rawRate / targetRate) : 0;
  }
  const target = Math.max(1, drill.targetValue);
  return Math.max(0, session.score / target);
}

/**
 * Mastery contribution in [0, 1] for a single session.
 */
export function computeSessionMastery(
  session: TrainingSession,
  drill: DrillSummary
): number {
  return clamp(computeSessionTargetRatio(session, drill), 0, 1);
}

export function filterSessionsByScope(
  sessions: TrainingSession[],
  drillLookup: Map<string, { skill: Skill; drill: DrillSummary }>,
  timeframe: TimeframeKey,
  modality: string,
  now: number = Date.now()
): TrainingSession[] {
  const days = timeframeToDays(timeframe);
  const cutoff = days !== null ? now - days * DAY_MS : -Infinity;
  return sessions.filter((s) => {
    if (s.timestamp < cutoff) return false;
    if (modality && modality !== "ALL") {
      const ref = drillLookup.get(s.drillId);
      if (!ref || !drillMatchesModality(ref.drill, modality)) return false;
    }
    return true;
  });
}

export function filterMatchesByScope(
  matches: MatchRecord[],
  timeframe: TimeframeKey,
  modality: string,
  now: number = Date.now()
): MatchRecord[] {
  const days = timeframeToDays(timeframe);
  const cutoff = days !== null ? now - days * DAY_MS : -Infinity;
  return matches.filter((m) => {
    if (m.timestamp < cutoff) return false;
    if (modality && modality !== "ALL") {
      if ((m.gameModality || "Libre") !== modality) return false;
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// Chart 1: Practice Consistency Calendar Heatmap
// ---------------------------------------------------------------------------

export interface CalendarCell {
  date: string;
  minutes: number;
  sessionCount: number;
  matchCount: number;
}

export interface PracticeCalendarData {
  startDate: string;
  endDate: string;
  cells: CalendarCell[];
  maxMinutes: number;
  activeDaysPerWeek: number;
  currentStreakDays: number;
  bestStreakDays: number;
  avgWeeklyMinutes: number;
  totalMinutes: number;
  totalSessions: number;
  totalMatches: number;
}

export function computePracticeCalendar(
  sessions: TrainingSession[],
  matches: MatchRecord[],
  now: number = Date.now(),
  weeks: number = 14
): PracticeCalendarData {
  const endDay = new Date(now);
  endDay.setHours(0, 0, 0, 0);
  const totalDays = weeks * 7;
  const startDay = new Date(endDay.getTime() - (totalDays - 1) * DAY_MS);

  const byDate = new Map<string, CalendarCell>();
  for (let i = 0; i < totalDays; i++) {
    const key = formatLocalDateKey(startDay.getTime() + i * DAY_MS);
    byDate.set(key, {
      date: key,
      minutes: 0,
      sessionCount: 0,
      matchCount: 0,
    });
  }

  let totalSeconds = 0;
  let totalSessions = 0;
  for (const s of sessions) {
    const key = formatLocalDateKey(s.timestamp);
    const cell = byDate.get(key);
    if (cell) {
      const mins = Math.max(1, Math.round((s.durationSeconds || 0) / 60));
      cell.minutes += mins;
      cell.sessionCount += 1;
      totalSeconds += s.durationSeconds || 0;
      totalSessions += 1;
    }
  }

  let totalMatches = 0;
  for (const m of matches) {
    const key = formatLocalDateKey(m.timestamp);
    const cell = byDate.get(key);
    if (cell) {
      cell.matchCount += 1;
      totalMatches += 1;
    }
  }

  const cells = Array.from(byDate.values());
  let maxMinutes = 0;
  let activeDays = 0;
  let bestStreakDays = 0;
  let running = 0;

  for (const c of cells) {
    if (c.minutes > maxMinutes) maxMinutes = c.minutes;
    const isActive = c.sessionCount > 0 || c.matchCount > 0;
    if (isActive) {
      activeDays += 1;
      running += 1;
      if (running > bestStreakDays) bestStreakDays = running;
    } else {
      running = 0;
    }
  }

  // Current streak: count backwards from today (allowing today to be empty if yesterday was active)
  let currentStreakDays = 0;
  let idx = cells.length - 1;
  if (
    idx >= 0 &&
    cells[idx].sessionCount === 0 &&
    cells[idx].matchCount === 0
  ) {
    idx -= 1;
  }
  while (
    idx >= 0 &&
    (cells[idx].sessionCount > 0 || cells[idx].matchCount > 0)
  ) {
    currentStreakDays += 1;
    idx -= 1;
  }

  const totalMinutes = Math.round(totalSeconds / 60);

  return {
    startDate: formatLocalDateKey(startDay.getTime()),
    endDate: formatLocalDateKey(endDay.getTime()),
    cells,
    maxMinutes,
    activeDaysPerWeek: round1(activeDays / weeks),
    currentStreakDays,
    bestStreakDays,
    avgWeeklyMinutes: Math.round(totalMinutes / weeks),
    totalMinutes,
    totalSessions,
    totalMatches,
  };
}

// ---------------------------------------------------------------------------
// Chart 2: Priority Compliance (Planned vs. Actual Training Time)
// ---------------------------------------------------------------------------

export interface PriorityComplianceItem {
  skillId: string;
  skillName: string;
  icon: string;
  priority: number;
  targetSharePct: number;
  actualSharePct: number;
  deltaPct: number; // actual - target (negative = under-trained)
  actualMinutes: number;
  sessionCount: number;
  status: "under" | "aligned" | "over";
}

export interface PriorityComplianceData {
  complianceScore: number | null; // 0..100 (100 = exact match with priority weights)
  totalMinutes: number;
  items: PriorityComplianceItem[];
}

export function computePriorityCompliance(
  skills: Skill[],
  sessionsInWindow: TrainingSession[],
  modality: string
): PriorityComplianceData {
  const eligibleSkills = skills.filter(
    (s) =>
      s.archivedAt === null &&
      s.drills.some(
        (d) => d.archivedAt === null && drillMatchesModality(d, modality)
      )
  );

  if (eligibleSkills.length === 0) {
    return { complianceScore: null, totalMinutes: 0, items: [] };
  }

  const secondsBySkill = new Map<string, number>();
  const countBySkill = new Map<string, number>();
  let totalSeconds = 0;

  const eligibleIds = new Set(eligibleSkills.map((s) => s.id));
  for (const s of sessionsInWindow) {
    if (!eligibleIds.has(s.skillId)) continue;
    const dur = Math.max(60, s.durationSeconds || 0);
    secondsBySkill.set(s.skillId, (secondsBySkill.get(s.skillId) ?? 0) + dur);
    countBySkill.set(s.skillId, (countBySkill.get(s.skillId) ?? 0) + 1);
    totalSeconds += dur;
  }

  const totalPriority = eligibleSkills.reduce(
    (sum, s) => sum + Math.max(1, s.priority),
    0
  );

  let absDiffSum = 0;
  const items: PriorityComplianceItem[] = eligibleSkills.map((s) => {
    const priority = Math.max(1, s.priority);
    const targetSharePct = round1((priority / totalPriority) * 100);
    const actualSec = secondsBySkill.get(s.id) ?? 0;
    const actualSharePct =
      totalSeconds > 0 ? round1((actualSec / totalSeconds) * 100) : 0;
    const deltaPct = round1(actualSharePct - targetSharePct);
    absDiffSum += Math.abs(actualSharePct - targetSharePct);

    const status: "under" | "aligned" | "over" =
      deltaPct <= -4 ? "under" : deltaPct >= 4 ? "over" : "aligned";

    return {
      skillId: s.id,
      skillName: s.name,
      icon: s.icon,
      priority,
      targetSharePct,
      actualSharePct,
      deltaPct,
      actualMinutes: Math.round(actualSec / 60),
      sessionCount: countBySkill.get(s.id) ?? 0,
      status,
    };
  });

  // Sort most under-trained first so priority gaps are immediately visible
  items.sort((a, b) => a.deltaPct - b.deltaPct);

  const complianceScore =
    totalSeconds > 0
      ? Math.round(clamp(100 - 0.5 * absDiffSum, 0, 100))
      : null;

  return {
    complianceScore,
    totalMinutes: Math.round(totalSeconds / 60),
    items,
  };
}

// ---------------------------------------------------------------------------
// Chart 3: Training Time Repartition (Weekly Stacked + Total Share Donut)
// ---------------------------------------------------------------------------

export interface TimeShareSlice {
  skillId: string;
  skillName: string;
  icon: string;
  minutes: number;
  sharePct: number;
  color: string;
}

export interface WeeklyRepartitionBucket {
  weekStartTs: number;
  weekLabel: string;
  minutesBySkill: Record<string, number>;
  totalMinutes: number;
}

export interface TimeRepartitionData {
  totalMinutes: number;
  slices: TimeShareSlice[];
  weeks: WeeklyRepartitionBucket[];
}

export function computeTimeRepartition(
  skills: Skill[],
  sessionsInWindow: TrainingSession[],
  now: number = Date.now(),
  maxWeeks: number = 12
): TimeRepartitionData {
  const skillMap = new Map(skills.map((s) => [s.id, s]));
  const minutesBySkill = new Map<string, number>();
  let totalMinutes = 0;

  for (const s of sessionsInWindow) {
    const mins = Math.max(1, Math.round((s.durationSeconds || 0) / 60));
    minutesBySkill.set(s.skillId, (minutesBySkill.get(s.skillId) ?? 0) + mins);
    totalMinutes += mins;
  }

  const slices: TimeShareSlice[] = Array.from(minutesBySkill.entries())
    .map(([skillId, minutes]) => {
      const skill = skillMap.get(skillId);
      return {
        skillId,
        skillName: skill?.name ?? "Unknown Skill",
        icon: skill?.icon ?? "🎯",
        minutes,
        sharePct: totalMinutes > 0 ? round1((minutes / totalMinutes) * 100) : 0,
        color: "",
      };
    })
    .sort((a, b) => b.minutes - a.minutes)
    .map((slice, idx) => ({
      ...slice,
      color: SKILL_PALETTE[idx % SKILL_PALETTE.length],
    }));

  // Build weekly stacked buckets spanning up to maxWeeks ending at current week
  const currentWeekStart = startOfIsoWeek(now);
  let earliestWeekStart = currentWeekStart - (maxWeeks - 1) * WEEK_MS;
  if (sessionsInWindow.length > 0) {
    const minTs = Math.min(...sessionsInWindow.map((s) => s.timestamp));
    const minWeek = startOfIsoWeek(minTs);
    if (minWeek > earliestWeekStart) {
      earliestWeekStart = minWeek;
    }
  }

  const weekMap = new Map<number, WeeklyRepartitionBucket>();
  for (
    let w = earliestWeekStart;
    w <= currentWeekStart;
    w += WEEK_MS
  ) {
    weekMap.set(w, {
      weekStartTs: w,
      weekLabel: formatShortDate(w),
      minutesBySkill: {},
      totalMinutes: 0,
    });
  }

  for (const s of sessionsInWindow) {
    const w = startOfIsoWeek(s.timestamp);
    const bucket = weekMap.get(w);
    if (!bucket) continue;
    const mins = Math.max(1, Math.round((s.durationSeconds || 0) / 60));
    bucket.minutesBySkill[s.skillId] =
      (bucket.minutesBySkill[s.skillId] ?? 0) + mins;
    bucket.totalMinutes += mins;
  }

  return {
    totalMinutes,
    slices,
    weeks: Array.from(weekMap.values()),
  };
}

// ---------------------------------------------------------------------------
// Chart 4: Skill Health Matrix (Weakness & Neglect Quadrant)
// ---------------------------------------------------------------------------

export type SkillHealthQuadrant =
  | "sharp"
  | "rust_risk"
  | "bottleneck"
  | "neglected"
  | "untrained";

export type TrendDirection = "improving" | "steady" | "declining" | "new";

export interface SkillHealthPoint {
  skillId: string;
  skillName: string;
  icon: string;
  priority: number;
  masteryPct: number | null;
  daysSinceLast: number | null;
  plotDays: number; // capped at 45 for readable X axis
  sessionCount: number;
  trend: TrendDirection;
  trendDeltaPct: number | null;
  quadrant: SkillHealthQuadrant;
}

export function computeSkillHealthMatrix(
  skills: Skill[],
  allSessions: TrainingSession[],
  modality: string,
  now: number = Date.now()
): SkillHealthPoint[] {
  const drillLookup = buildDrillLookup(skills);
  const eligibleSkills = skills.filter(
    (s) =>
      s.archivedAt === null &&
      s.drills.some(
        (d) => d.archivedAt === null && drillMatchesModality(d, modality)
      )
  );

  // Group relevant sessions per skill (newest-first)
  const sessionsBySkill = new Map<string, TrainingSession[]>();
  for (const s of allSessions) {
    const ref = drillLookup.get(s.drillId);
    if (!ref || !drillMatchesModality(ref.drill, modality)) continue;
    const list = sessionsBySkill.get(s.skillId);
    if (list) list.push(s);
    else sessionsBySkill.set(s.skillId, [s]);
  }

  const out: SkillHealthPoint[] = [];

  for (const skill of eligibleSkills) {
    const skillSessions = (sessionsBySkill.get(skill.id) ?? [])
      .slice()
      .sort((a, b) => b.timestamp - a.timestamp);

    if (skillSessions.length === 0) {
      out.push({
        skillId: skill.id,
        skillName: skill.name,
        icon: skill.icon,
        priority: skill.priority,
        masteryPct: null,
        daysSinceLast: null,
        plotDays: 45,
        sessionCount: 0,
        trend: "new",
        trendDeltaPct: null,
        quadrant: "untrained",
      });
      continue;
    }

    // Weighted mastery over up to 8 most recent sessions (exponential recency decay)
    const recentSlice = skillSessions.slice(0, 8);
    let wSum = 0;
    let wTot = 0;
    const chronPerf: number[] = [];
    for (let i = 0; i < recentSlice.length; i++) {
      const ses = recentSlice[i];
      const ref = drillLookup.get(ses.drillId);
      if (!ref) continue;
      const m = computeSessionMastery(ses, ref.drill);
      const w = Math.pow(0.78, i);
      wSum += m * w;
      wTot += w;
      chronPerf.unshift(m * 100);
    }

    const masteryPct = wTot > 0 ? Math.round((wSum / wTot) * 100) : null;
    const daysSinceLast = Math.max(
      0,
      Math.round((now - skillSessions[0].timestamp) / DAY_MS)
    );
    const plotDays = Math.min(45, daysSinceLast);

    let trend: TrendDirection = "new";
    let trendDeltaPct: number | null = null;
    if (chronPerf.length >= 4) {
      const mid = Math.floor(chronPerf.length / 2);
      const earlyAvg =
        chronPerf.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
      const lateAvg =
        chronPerf.slice(mid).reduce((a, b) => a + b, 0) /
        (chronPerf.length - mid);
      trendDeltaPct = Math.round(lateAvg - earlyAvg);
      trend =
        trendDeltaPct >= 6
          ? "improving"
          : trendDeltaPct <= -6
            ? "declining"
            : "steady";
    } else if (chronPerf.length >= 2) {
      trend = "steady";
      trendDeltaPct = Math.round(chronPerf[chronPerf.length - 1] - chronPerf[0]);
    }

    let quadrant: SkillHealthQuadrant = "untrained";
    if (masteryPct !== null) {
      const highMastery = masteryPct >= 70;
      const stale = daysSinceLast >= 14;
      if (highMastery && !stale) quadrant = "sharp";
      else if (highMastery && stale) quadrant = "rust_risk";
      else if (!highMastery && !stale) quadrant = "bottleneck";
      else quadrant = "neglected";
    }

    out.push({
      skillId: skill.id,
      skillName: skill.name,
      icon: skill.icon,
      priority: skill.priority,
      masteryPct,
      daysSinceLast,
      plotDays,
      sessionCount: skillSessions.length,
      trend,
      trendDeltaPct,
      quadrant,
    });
  }

  return out;
}

// ---------------------------------------------------------------------------
// Chart 5: Skill & Difficulty Radar (Current vs Previous Period)
// ---------------------------------------------------------------------------

export interface RadarSkillPoint {
  skillId: string;
  skillName: string;
  icon: string;
  currentPct: number;
  previousPct: number;
  deltaPct: number;
  currentCount: number;
}

export interface RadarDifficultyPoint {
  difficulty: Difficulty;
  currentPct: number;
  previousPct: number;
  deltaPct: number;
  currentCount: number;
}

export interface SkillRadarData {
  bySkill: RadarSkillPoint[];
  byDifficulty: RadarDifficultyPoint[];
  currentLabel: string;
  previousLabel: string;
}

export function computeSkillRadar(
  skills: Skill[],
  allSessions: TrainingSession[],
  timeframe: TimeframeKey,
  modality: string,
  now: number = Date.now()
): SkillRadarData {
  const drillLookup = buildDrillLookup(skills);
  const matchingAll = allSessions
    .filter((s) => {
      if (modality && modality !== "ALL") {
        const ref = drillLookup.get(s.drillId);
        if (!ref || !drillMatchesModality(ref.drill, modality)) return false;
      }
      return true;
    })
    .sort((a, b) => a.timestamp - b.timestamp);

  const days = timeframeToDays(timeframe);
  let currentSessions: TrainingSession[];
  let previousSessions: TrainingSession[];
  let currentLabel: string;
  let previousLabel: string;

  if (days !== null) {
    const curStart = now - days * DAY_MS;
    const prevStart = now - days * 2 * DAY_MS;
    currentSessions = matchingAll.filter((s) => s.timestamp >= curStart);
    previousSessions = matchingAll.filter(
      (s) => s.timestamp >= prevStart && s.timestamp < curStart
    );
    currentLabel = `Last ${days}d`;
    previousLabel = `Prior ${days}d`;
  } else {
    const mid = Math.floor(matchingAll.length / 2);
    previousSessions = matchingAll.slice(0, mid);
    currentSessions = matchingAll.slice(mid);
    currentLabel = "Recent Half";
    previousLabel = "Earlier Half";
  }

  function avgMasteryMap(
    list: TrainingSession[],
    keyFn: (s: TrainingSession, drill: DrillSummary) => string
  ): Map<string, { avg: number; count: number }> {
    const acc = new Map<string, { sum: number; count: number }>();
    for (const s of list) {
      const ref = drillLookup.get(s.drillId);
      if (!ref) continue;
      const k = keyFn(s, ref.drill);
      const m = computeSessionMastery(s, ref.drill) * 100;
      const prev = acc.get(k);
      if (prev) {
        prev.sum += m;
        prev.count += 1;
      } else {
        acc.set(k, { sum: m, count: 1 });
      }
    }
    const res = new Map<string, { avg: number; count: number }>();
    for (const [k, v] of acc) {
      res.set(k, { avg: Math.round(v.sum / v.count), count: v.count });
    }
    return res;
  }

  const curBySkill = avgMasteryMap(currentSessions, (s) => s.skillId);
  const prevBySkill = avgMasteryMap(previousSessions, (s) => s.skillId);

  const eligibleSkills = skills.filter(
    (s) =>
      s.archivedAt === null &&
      s.drills.some(
        (d) => d.archivedAt === null && drillMatchesModality(d, modality)
      )
  );

  const bySkill: RadarSkillPoint[] = eligibleSkills
    .filter((s) => curBySkill.has(s.id) || prevBySkill.has(s.id))
    .map((s) => {
      const cur = curBySkill.get(s.id);
      const prev = prevBySkill.get(s.id);
      const currentPct = cur?.avg ?? 0;
      const previousPct = prev?.avg ?? 0;
      return {
        skillId: s.id,
        skillName: s.name,
        icon: s.icon,
        currentPct,
        previousPct,
        deltaPct: currentPct - previousPct,
        currentCount: cur?.count ?? 0,
      };
    });

  const curByDiff = avgMasteryMap(currentSessions, (_s, d) => d.difficulty);
  const prevByDiff = avgMasteryMap(previousSessions, (_s, d) => d.difficulty);
  const diffs: Difficulty[] = ["Beginner", "Intermediate", "Advanced"];
  const byDifficulty: RadarDifficultyPoint[] = diffs.map((difficulty) => {
    const cur = curByDiff.get(difficulty);
    const prev = prevByDiff.get(difficulty);
    const currentPct = cur?.avg ?? 0;
    const previousPct = prev?.avg ?? 0;
    return {
      difficulty,
      currentPct,
      previousPct,
      deltaPct: currentPct - previousPct,
      currentCount: cur?.count ?? 0,
    };
  });

  return { bySkill, byDifficulty, currentLabel, previousLabel };
}

// ---------------------------------------------------------------------------
// Chart 6: Root Error Cause Analysis (Technique / Conception / Mental)
// ---------------------------------------------------------------------------

export interface ErrorCauseSkillRow {
  skillId: string;
  skillName: string;
  icon: string;
  Technique: number;
  Conception: number;
  Mental: number;
  total: number;
}

export interface ErrorCauseTrendBucket {
  periodLabel: string;
  Technique: number;
  Conception: number;
  Mental: number;
}

export interface ErrorCauseAnalytics {
  totalSessions: number;
  taggedSessions: number;
  totals: Record<ErrorCause, number>;
  sharesPct: Record<ErrorCause, number>;
  dominantCause: ErrorCause | null;
  bySkill: ErrorCauseSkillRow[];
  trend: ErrorCauseTrendBucket[];
}

export function computeErrorCauseAnalytics(
  skills: Skill[],
  sessionsInWindow: TrainingSession[]
): ErrorCauseAnalytics {
  const skillMap = new Map(skills.map((s) => [s.id, s]));
  const totals: Record<ErrorCause, number> = {
    Technique: 0,
    Conception: 0,
    Mental: 0,
  };

  let taggedSessions = 0;
  const skillAcc = new Map<string, ErrorCauseSkillRow>();

  for (const s of sessionsInWindow) {
    const causes = s.errorCauses ?? [];
    if (causes.length === 0) continue;
    taggedSessions += 1;

    let row = skillAcc.get(s.skillId);
    if (!row) {
      const sk = skillMap.get(s.skillId);
      row = {
        skillId: s.skillId,
        skillName: sk?.name ?? "Unknown Skill",
        icon: sk?.icon ?? "🎯",
        Technique: 0,
        Conception: 0,
        Mental: 0,
        total: 0,
      };
      skillAcc.set(s.skillId, row);
    }

    for (const c of causes) {
      if (c in totals) {
        totals[c] += 1;
        row[c] += 1;
        row.total += 1;
      }
    }
  }

  const grandTotal = totals.Technique + totals.Conception + totals.Mental;
  const sharesPct: Record<ErrorCause, number> = {
    Technique: grandTotal > 0 ? round1((totals.Technique / grandTotal) * 100) : 0,
    Conception:
      grandTotal > 0 ? round1((totals.Conception / grandTotal) * 100) : 0,
    Mental: grandTotal > 0 ? round1((totals.Mental / grandTotal) * 100) : 0,
  };

  let dominantCause: ErrorCause | null = null;
  if (grandTotal > 0) {
    dominantCause = ERROR_CAUSES.reduce((best, c) =>
      totals[c] > totals[best] ? c : best
    );
  }

  const bySkill = Array.from(skillAcc.values()).sort(
    (a, b) => b.total - a.total
  );

  // Trend over chronological biweekly buckets
  const chronological = sessionsInWindow
    .filter((s) => (s.errorCauses ?? []).length > 0)
    .slice()
    .sort((a, b) => a.timestamp - b.timestamp);

  const trendMap = new Map<number, ErrorCauseTrendBucket>();
  for (const s of chronological) {
    const weekStart = startOfIsoWeek(s.timestamp);
    // Group into 2-week buckets anchored to epoch weeks
    const biweekIdx = Math.floor(weekStart / (2 * WEEK_MS));
    const bucketTs = biweekIdx * 2 * WEEK_MS;
    let bucket = trendMap.get(bucketTs);
    if (!bucket) {
      bucket = {
        periodLabel: formatShortDate(weekStart),
        Technique: 0,
        Conception: 0,
        Mental: 0,
      };
      trendMap.set(bucketTs, bucket);
    }
    for (const c of s.errorCauses) {
      if (c === "Technique" || c === "Conception" || c === "Mental") {
        bucket[c] += 1;
      }
    }
  }

  const trend = Array.from(trendMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => v);

  return {
    totalSessions: sessionsInWindow.length,
    taggedSessions,
    totals,
    sharesPct,
    dominantCause,
    bySkill,
    trend,
  };
}

// ---------------------------------------------------------------------------
// Chart 7: Drill Momentum & Plateau Tracker
// ---------------------------------------------------------------------------

export type DrillMomentumStatus =
  | "improving"
  | "plateaued"
  | "regressing"
  | "mastered"
  | "needs_work"
  | "steady";

export interface DrillMomentumItem {
  drillId: string;
  skillId: string;
  drillName: string;
  skillName: string;
  skillIcon: string;
  difficulty: Difficulty;
  evaluationType: DrillSummary["evaluationType"];
  sessionCount: number;
  earlyPct: number; // % of target (capped 0..140)
  recentPct: number; // % of target (capped 0..140)
  deltaPct: number;
  daysSinceLast: number;
  status: DrillMomentumStatus;
  topErrorCause: ErrorCause | null;
}

export function computeDrillMomentum(
  skills: Skill[],
  sessionsInWindow: TrainingSession[],
  modality: string,
  now: number = Date.now()
): DrillMomentumItem[] {
  const drillLookup = buildDrillLookup(skills);
  const sessionsByDrill = new Map<string, TrainingSession[]>();

  for (const s of sessionsInWindow) {
    const ref = drillLookup.get(s.drillId);
    if (!ref || ref.drill.archivedAt !== null || ref.skill.archivedAt !== null)
      continue;
    if (!drillMatchesModality(ref.drill, modality)) continue;
    const list = sessionsByDrill.get(s.drillId);
    if (list) list.push(s);
    else sessionsByDrill.set(s.drillId, [s]);
  }

  const items: DrillMomentumItem[] = [];

  for (const [drillId, list] of sessionsByDrill) {
    const ref = drillLookup.get(drillId);
    if (!ref) continue;
    const { skill, drill } = ref;
    const chron = list.slice().sort((a, b) => a.timestamp - b.timestamp);
    const ratios = chron.map((s) =>
      Math.round(clamp(computeSessionTargetRatio(s, drill) * 100, 0, 140))
    );

    const n = ratios.length;
    let earlyPct: number;
    let recentPct: number;

    if (n === 1) {
      earlyPct = ratios[0];
      recentPct = ratios[0];
    } else if (n < 5) {
      const split = Math.floor(n / 2);
      earlyPct = Math.round(
        ratios.slice(0, split).reduce((a, b) => a + b, 0) / split
      );
      recentPct = Math.round(
        ratios.slice(split).reduce((a, b) => a + b, 0) / (n - split)
      );
    } else {
      const k = Math.min(3, Math.floor(n / 2));
      earlyPct = Math.round(
        ratios.slice(0, k).reduce((a, b) => a + b, 0) / k
      );
      recentPct = Math.round(
        ratios.slice(n - k).reduce((a, b) => a + b, 0) / k
      );
    }

    const deltaPct = recentPct - earlyPct;
    const daysSinceLast = Math.max(
      0,
      Math.round((now - chron[n - 1].timestamp) / DAY_MS)
    );

    // Top error cause for this drill
    const causeCounts: Record<ErrorCause, number> = {
      Technique: 0,
      Conception: 0,
      Mental: 0,
    };
    for (const s of chron) {
      for (const c of s.errorCauses ?? []) {
        if (c in causeCounts) causeCounts[c] += 1;
      }
    }
    const maxCauseCount = Math.max(
      causeCounts.Technique,
      causeCounts.Conception,
      causeCounts.Mental
    );
    const topErrorCause: ErrorCause | null =
      maxCauseCount > 0
        ? ERROR_CAUSES.reduce((best, c) =>
            causeCounts[c] > causeCounts[best] ? c : best
          )
        : null;

    let status: DrillMomentumStatus;
    if (n >= 3 && deltaPct <= -10) {
      status = "regressing";
    } else if (n >= 4 && Math.abs(deltaPct) <= 5 && recentPct < 80) {
      status = "plateaued";
    } else if (recentPct >= 88 && deltaPct > -10) {
      status = "mastered";
    } else if (n >= 2 && deltaPct >= 8) {
      status = "improving";
    } else if (recentPct < 70) {
      status = "needs_work";
    } else {
      status = "steady";
    }

    items.push({
      drillId,
      skillId: skill.id,
      drillName: drill.name,
      skillName: skill.name,
      skillIcon: skill.icon,
      difficulty: drill.difficulty,
      evaluationType: drill.evaluationType,
      sessionCount: n,
      earlyPct,
      recentPct,
      deltaPct,
      daysSinceLast,
      status,
      topErrorCause,
    });
  }

  const priorityOrder: Record<DrillMomentumStatus, number> = {
    regressing: 0,
    plateaued: 1,
    needs_work: 2,
    improving: 3,
    steady: 4,
    mastered: 5,
  };

  items.sort((a, b) => {
    const pDiff = priorityOrder[a.status] - priorityOrder[b.status];
    if (pDiff !== 0) return pDiff;
    return a.recentPct - b.recentPct;
  });

  return items;
}

// ---------------------------------------------------------------------------
// Chart 8: Enhanced Single-Drill Deep Dive
// ---------------------------------------------------------------------------

export interface DrillDeepDivePoint {
  index: number;
  date: string;
  timestamp: number;
  value: number; // % for success_rate, raw score for streak/high_score
  rolling3: number;
  targetRatioPct: number;
  score: number;
  attempts: number | null;
  durationMinutes: number;
  errorCauses: ErrorCause[];
  notes: string;
}

export interface DrillDeepDiveData {
  isSuccessRate: boolean;
  targetLineValue: number | null;
  recentAvgLabel: string;
  bestLabel: string;
  trendDeltaLabel: string;
  trendPositive: boolean | null;
  consistencyLabel: string;
  consistencyRating: "Steady" | "Moderate" | "Erratic" | "N/A";
  series: DrillDeepDivePoint[];
}

export function computeDrillDeepDive(
  sessions: TrainingSession[],
  drill: DrillSummary | null
): DrillDeepDiveData {
  const chron = sessions.slice().sort((a, b) => a.timestamp - b.timestamp);
  const isSuccessRate =
    drill !== null ? drill.evaluationType === "success_rate" : true;

  const rawValues: number[] = [];
  const series: DrillDeepDivePoint[] = chron.map((s, idx) => {
    const attempts =
      s.attempts ?? drill?.attemptsPerSet ?? drill?.targetValue ?? 0;
    const value = isSuccessRate
      ? attempts > 0
        ? round1((s.score / attempts) * 100)
        : 0
      : s.score;
    rawValues.push(value);

    const windowStart = Math.max(0, idx - 2);
    const windowSlice = rawValues.slice(windowStart, idx + 1);
    const rolling3 = round1(
      windowSlice.reduce((a, b) => a + b, 0) / windowSlice.length
    );

    const targetRatioPct = drill
      ? Math.round(computeSessionTargetRatio(s, drill) * 100)
      : 0;

    return {
      index: idx + 1,
      date: formatShortDate(s.timestamp),
      timestamp: s.timestamp,
      value,
      rolling3,
      targetRatioPct,
      score: s.score,
      attempts: s.attempts,
      durationMinutes: Math.max(1, Math.round((s.durationSeconds || 0) / 60)),
      errorCauses: s.errorCauses ?? [],
      notes: s.notes ?? "",
    };
  });

  let targetLineValue: number | null = null;
  if (drill) {
    if (isSuccessRate) {
      const denom = drill.attemptsPerSet ?? drill.targetValue;
      targetLineValue =
        denom > 0 ? round1((drill.targetValue / denom) * 100) : 100;
    } else {
      targetLineValue = drill.targetValue;
    }
  }

  const unit = isSuccessRate ? "%" : "";
  const recentSlice = rawValues.slice(-5);
  const recentAvg =
    recentSlice.length > 0
      ? round1(recentSlice.reduce((a, b) => a + b, 0) / recentSlice.length)
      : 0;
  const bestVal = rawValues.length > 0 ? Math.max(...rawValues) : 0;

  let trendDeltaLabel = "—";
  let trendPositive: boolean | null = null;
  if (rawValues.length >= 2) {
    const split = Math.max(1, Math.floor(rawValues.length / 2));
    const early =
      rawValues.slice(0, split).reduce((a, b) => a + b, 0) / split;
    const late =
      rawValues.slice(split).reduce((a, b) => a + b, 0) /
      (rawValues.length - split);
    const diff = round1(late - early);
    trendDeltaLabel = `${diff > 0 ? "+" : ""}${diff}${unit}`;
    trendPositive = diff > 0 ? true : diff < 0 ? false : null;
  }

  let consistencyLabel = "—";
  let consistencyRating: "Steady" | "Moderate" | "Erratic" | "N/A" = "N/A";
  if (rawValues.length >= 3) {
    const mean = rawValues.reduce((a, b) => a + b, 0) / rawValues.length;
    const variance =
      rawValues.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) /
      rawValues.length;
    const sd = Math.sqrt(variance);
    consistencyLabel = `±${round1(sd)}${unit}`;
    const cv = mean > 0 ? sd / mean : 1;
    consistencyRating =
      cv <= 0.16 ? "Steady" : cv <= 0.3 ? "Moderate" : "Erratic";
  }

  return {
    isSuccessRate,
    targetLineValue,
    recentAvgLabel: `${recentAvg}${unit}`,
    bestLabel: `${bestVal}${unit}`,
    trendDeltaLabel,
    trendPositive,
    consistencyLabel,
    consistencyRating,
    series,
  };
}

// ---------------------------------------------------------------------------
// Chart 9: Match Form & Practice Volume Overlay
// ---------------------------------------------------------------------------

export interface MatchFormPoint {
  index: number;
  date: string;
  timestamp: number;
  average: number;
  rolling5Average: number;
  successRate: number;
  rolling5SuccessRate: number;
  highRun: number;
  rolling5HighRun: number;
  prior7dPracticeHours: number;
  points: number;
  innings: number;
  adversary: string;
  level: string;
  tableSize: string;
  outcome: MatchOutcome | null;
  matchType: MatchType;
  notes: string;
}

export interface MatchFormAnalytics {
  overallAverage: number;
  rolling5Average: number;
  rollingDelta: number;
  bestAverage: number;
  overallSuccessRate: number;
  overallHighRun: number;
  wins: number;
  draws: number;
  losses: number;
  winRatePct: number | null;
  series: MatchFormPoint[];
}

export function computeMatchFormAnalytics(
  matchesInWindow: MatchRecord[],
  allSessionsForModality: TrainingSession[]
): MatchFormAnalytics {
  const chron = matchesInWindow
    .slice()
    .sort((a, b) => a.timestamp - b.timestamp);

  const avgList: number[] = [];
  const rateList: number[] = [];
  const runList: number[] = [];

  const series: MatchFormPoint[] = chron.map((m, idx) => {
    const average =
      m.setsPlayed > 0 ? round2(m.pointsScored / m.setsPlayed) : 0;
    const denom = m.pointsScored + m.setsPlayed;
    const successRate =
      denom > 0 ? round1((m.pointsScored / denom) * 100) : 0;
    const highRun = m.highRun;

    avgList.push(average);
    rateList.push(successRate);
    runList.push(highRun);

    const wStart = Math.max(0, idx - 4);
    const wLen = idx - wStart + 1;
    const rolling5Average = round2(
      avgList.slice(wStart, idx + 1).reduce((a, b) => a + b, 0) / wLen
    );
    const rolling5SuccessRate = round1(
      rateList.slice(wStart, idx + 1).reduce((a, b) => a + b, 0) / wLen
    );
    const rolling5HighRun = round1(
      runList.slice(wStart, idx + 1).reduce((a, b) => a + b, 0) / wLen
    );

    // Practice hours logged in the 7 days immediately preceding this match
    const windowStartTs = m.timestamp - WEEK_MS;
    let priorSeconds = 0;
    for (const s of allSessionsForModality) {
      if (s.timestamp >= windowStartTs && s.timestamp <= m.timestamp) {
        priorSeconds += s.durationSeconds || 0;
      }
    }

    return {
      index: idx + 1,
      date: formatShortDate(m.timestamp),
      timestamp: m.timestamp,
      average,
      rolling5Average,
      successRate,
      rolling5SuccessRate,
      highRun,
      rolling5HighRun,
      prior7dPracticeHours: round1(priorSeconds / 3600),
      points: m.pointsScored,
      innings: m.setsPlayed,
      adversary: m.adversaryName,
      level: m.adversaryLevel,
      tableSize: m.tableSize || "2.8m",
      outcome: m.outcome ?? null,
      matchType: m.matchType ?? "Friendly",
      notes: m.notes ?? "",
    };
  });

  const totalPoints = chron.reduce((acc, m) => acc + m.pointsScored, 0);
  const totalInnings = chron.reduce((acc, m) => acc + m.setsPlayed, 0);
  const overallAverage =
    totalInnings > 0 ? round2(totalPoints / totalInnings) : 0;
  const rolling5Average =
    series.length > 0 ? series[series.length - 1].rolling5Average : 0;
  const rollingDelta = round2(rolling5Average - overallAverage);
  const bestAverage =
    series.length > 0 ? Math.max(...series.map((p) => p.average)) : 0;
  const overallSuccessRate =
    totalPoints + totalInnings > 0
      ? round1((totalPoints / (totalPoints + totalInnings)) * 100)
      : 0;
  const overallHighRun =
    chron.length > 0 ? Math.max(...chron.map((m) => m.highRun)) : 0;

  let wins = 0;
  let draws = 0;
  let losses = 0;
  for (const m of chron) {
    if (m.outcome === "Win") wins += 1;
    else if (m.outcome === "Draw") draws += 1;
    else if (m.outcome === "Loss") losses += 1;
  }
  const decided = wins + draws + losses;
  const winRatePct = decided > 0 ? Math.round((wins / decided) * 100) : null;

  return {
    overallAverage,
    rolling5Average,
    rollingDelta,
    bestAverage,
    overallSuccessRate,
    overallHighRun,
    wins,
    draws,
    losses,
    winRatePct,
    series,
  };
}

// ---------------------------------------------------------------------------
// Chart 10: Contextual Weakness Breakdown (Match Type, Table, Level, Outcome)
// ---------------------------------------------------------------------------

export interface MatchContextBucket {
  label: string;
  count: number;
  average: number;
  successRate: number;
  avgHighRun: number;
  winRatePct: number | null;
}

export interface MatchContextBreakdown {
  byMatchType: MatchContextBucket[];
  byTableSize: MatchContextBucket[];
  byOpponentLevel: MatchContextBucket[];
  byOutcome: MatchContextBucket[];
}

function summarizeMatchBucket(
  label: string,
  list: MatchRecord[]
): MatchContextBucket {
  const pts = list.reduce((a, m) => a + m.pointsScored, 0);
  const inn = list.reduce((a, m) => a + m.setsPlayed, 0);
  const avg = inn > 0 ? round2(pts / inn) : 0;
  const successRate = pts + inn > 0 ? round1((pts / (pts + inn)) * 100) : 0;
  const avgHighRun =
    list.length > 0
      ? round1(list.reduce((a, m) => a + m.highRun, 0) / list.length)
      : 0;
  let wins = 0;
  let decided = 0;
  for (const m of list) {
    if (m.outcome) {
      decided += 1;
      if (m.outcome === "Win") wins += 1;
    }
  }
  return {
    label,
    count: list.length,
    average: avg,
    successRate,
    avgHighRun,
    winRatePct: decided > 0 ? Math.round((wins / decided) * 100) : null,
  };
}

function groupByOrderedKeys(
  matches: MatchRecord[],
  keyFn: (m: MatchRecord) => string | null,
  preferredOrder: readonly string[]
): MatchContextBucket[] {
  const map = new Map<string, MatchRecord[]>();
  for (const m of matches) {
    const k = keyFn(m);
    if (!k) continue;
    const list = map.get(k);
    if (list) list.push(m);
    else map.set(k, [m]);
  }
  const keys = Array.from(map.keys()).sort((a, b) => {
    const ia = preferredOrder.indexOf(a);
    const ib = preferredOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
  return keys.map((k) => summarizeMatchBucket(k, map.get(k)!));
}

export function computeMatchContextBreakdown(
  matchesInWindow: MatchRecord[]
): MatchContextBreakdown {
  return {
    byMatchType: groupByOrderedKeys(
      matchesInWindow,
      (m) => m.matchType || "Friendly",
      MATCH_TYPES
    ),
    byTableSize: groupByOrderedKeys(
      matchesInWindow,
      (m) => m.tableSize || "2.8m",
      ["2.8m", "3.1m"]
    ),
    byOpponentLevel: groupByOrderedKeys(
      matchesInWindow,
      (m) => m.adversaryLevel || "Intermediate",
      ["Beginner", "Intermediate", "Advanced", "Pro"]
    ),
    byOutcome: groupByOrderedKeys(
      matchesInWindow,
      (m) => m.outcome ?? null,
      MATCH_OUTCOMES
    ),
  };
}

// ---------------------------------------------------------------------------
// Chart 11: Scoring Profile (Steadiness vs. Explosiveness Scatter)
// ---------------------------------------------------------------------------

export interface ScoringProfilePoint {
  average: number;
  highRun: number;
  explosivenessRatio: number; // highRun / max(0.1, average)
  date: string;
  adversary: string;
  level: string;
  tableSize: string;
  matchType: MatchType;
  outcome: MatchOutcome | null;
  points: number;
  innings: number;
  notes: string;
}

export interface ScoringProfileData {
  medianAverage: number;
  medianHighRun: number;
  points: ScoringProfilePoint[];
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? round2((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

export function computeScoringProfile(
  matchesInWindow: MatchRecord[]
): ScoringProfileData {
  const points: ScoringProfilePoint[] = matchesInWindow.map((m) => {
    const average =
      m.setsPlayed > 0 ? round2(m.pointsScored / m.setsPlayed) : 0;
    return {
      average,
      highRun: m.highRun,
      explosivenessRatio: round1(m.highRun / Math.max(0.1, average)),
      date: formatShortDate(m.timestamp),
      adversary: m.adversaryName,
      level: m.adversaryLevel,
      tableSize: m.tableSize || "2.8m",
      matchType: m.matchType || "Friendly",
      outcome: m.outcome ?? null,
      points: m.pointsScored,
      innings: m.setsPlayed,
      notes: m.notes ?? "",
    };
  });

  return {
    medianAverage: median(points.map((p) => p.average)),
    medianHighRun: median(points.map((p) => p.highRun)),
    points,
  };
}

// ---------------------------------------------------------------------------
// Deterministic Coach Insights Engine
// ---------------------------------------------------------------------------

export type InsightSeverity = "alert" | "warning" | "positive" | "info";

export interface CoachInsight {
  id: string;
  severity: InsightSeverity;
  category: string;
  title: string;
  detail: string;
  actionTab?: "overview" | "drills" | "matches";
  targetSkillId?: string;
  targetDrillId?: string;
}

export function computeCoachInsights(params: {
  priorityCompliance: PriorityComplianceData;
  healthMatrix: SkillHealthPoint[];
  drillMomentum: DrillMomentumItem[];
  errorCauses: ErrorCauseAnalytics;
  matchContexts: MatchContextBreakdown;
}): CoachInsight[] {
  const insights: CoachInsight[] = [];
  const {
    priorityCompliance,
    healthMatrix,
    drillMomentum,
    errorCauses,
    matchContexts,
  } = params;

  // 1. Regression alert (highest priority)
  const topRegressing = drillMomentum.find((d) => d.status === "regressing");
  if (topRegressing) {
    insights.push({
      id: `reg_${topRegressing.drillId}`,
      severity: "alert",
      category: "Regression",
      title: `${topRegressing.drillName} slipped ${topRegressing.deltaPct}%`,
      detail: `Dropped from ${topRegressing.earlyPct}% to ${topRegressing.recentPct}% of target across ${topRegressing.sessionCount} sessions${
        topRegressing.topErrorCause
          ? ` (mostly ${topRegressing.topErrorCause} errors)`
          : ""
      }.`,
      actionTab: "drills",
      targetSkillId: topRegressing.skillId,
      targetDrillId: topRegressing.drillId,
    });
  }

  // 2. Plateau / Active Bottleneck
  const topPlateau = drillMomentum.find((d) => d.status === "plateaued");
  if (topPlateau) {
    insights.push({
      id: `plat_${topPlateau.drillId}`,
      severity: "alert",
      category: "Bottleneck",
      title: `Plateau on ${topPlateau.drillName}`,
      detail: `Flat at ~${topPlateau.recentPct}% of target over ${topPlateau.sessionCount} sessions${
        topPlateau.topErrorCause
          ? ` — ${topPlateau.topErrorCause} is the #1 error tag`
          : ""
      }. Consider stepping down difficulty or auditing video/protocol.`,
      actionTab: "drills",
      targetSkillId: topPlateau.skillId,
      targetDrillId: topPlateau.drillId,
    });
  }

  // 3. Priority allocation drift
  const mostUnder = priorityCompliance.items.find((i) => i.deltaPct <= -6);
  const mostOver = [...priorityCompliance.items]
    .sort((a, b) => b.deltaPct - a.deltaPct)
    .find((i) => i.deltaPct >= 8);
  if (mostUnder) {
    insights.push({
      id: `alloc_${mostUnder.skillId}`,
      severity: "warning",
      category: "Priority Drift",
      title: `${mostUnder.skillName} is under-trained (${mostUnder.actualSharePct}% vs ${mostUnder.targetSharePct}% goal)`,
      detail: mostOver
        ? `Meanwhile ${mostOver.skillName} takes ${mostOver.actualSharePct}% of your time (+${mostOver.deltaPct}% over target).`
        : `Allocate more sessions here to match its priority weight (${mostUnder.priority}).`,
      actionTab: "overview",
      targetSkillId: mostUnder.skillId,
    });
  }

  // 4. Rust / decay warning on mastered skill
  const rustSkill = healthMatrix
    .filter((s) => s.quadrant === "rust_risk")
    .sort((a, b) => (b.daysSinceLast ?? 0) - (a.daysSinceLast ?? 0))[0];
  if (rustSkill) {
    insights.push({
      id: `rust_${rustSkill.skillId}`,
      severity: "warning",
      category: "Rust Risk",
      title: `${rustSkill.skillName} untouched for ${rustSkill.daysSinceLast}d`,
      detail: `Mastered at ${rustSkill.masteryPct}%, but overdue for a quick 10-min maintenance check.`,
      actionTab: "drills",
      targetSkillId: rustSkill.skillId,
    });
  }

  // 5. Match context weakness (Competition pressure OR 3.1m table drop)
  const friendly = matchContexts.byMatchType.find(
    (b) => b.label === "Friendly"
  );
  const comp = matchContexts.byMatchType.find(
    (b) => b.label === "Competition"
  );
  if (
    friendly &&
    comp &&
    friendly.count >= 2 &&
    comp.count >= 2 &&
    friendly.average > 0 &&
    comp.average / friendly.average <= 0.85
  ) {
    const dropPct = Math.round((1 - comp.average / friendly.average) * 100);
    insights.push({
      id: "match_comp_gap",
      severity: "warning",
      category: "Match Pressure",
      title: `Competition avg is ${dropPct}% lower than Friendly`,
      detail: `${comp.average} avg in Competition (n=${comp.count}) vs ${friendly.average} in Friendly (n=${friendly.count}). Focus on pre-shot protocol under pressure.`,
      actionTab: "matches",
    });
  } else {
    const t28 = matchContexts.byTableSize.find((b) => b.label === "2.8m");
    const t31 = matchContexts.byTableSize.find((b) => b.label === "3.1m");
    if (
      t28 &&
      t31 &&
      t28.count >= 2 &&
      t31.count >= 2 &&
      t28.average > 0 &&
      t31.average / t28.average <= 0.85
    ) {
      const dropPct = Math.round((1 - t31.average / t28.average) * 100);
      insights.push({
        id: "match_table_gap",
        severity: "info",
        category: "Table Adaptation",
        title: `3.1m match avg drops ${dropPct}% vs 2.8m`,
        detail: `${t31.average} avg on 3.1m (n=${t31.count}) vs ${t28.average} on 2.8m (n=${t28.count}).`,
        actionTab: "matches",
      });
    }
  }

  // 6. Dominant error cause
  if (errorCauses.dominantCause && errorCauses.taggedSessions >= 3) {
    const dom = errorCauses.dominantCause;
    insights.push({
      id: `err_${dom}`,
      severity: "info",
      category: "Error Pattern",
      title: `${dom} drives ${errorCauses.sharesPct[dom]}% of logged errors`,
      detail: `Tagged in ${errorCauses.totals[dom]} of ${errorCauses.taggedSessions} error-audited sessions. Inspect by skill in Skills & Drills.`,
      actionTab: "drills",
    });
  }

  // 7. Positive highlight (biggest improver)
  const topImprover = drillMomentum
    .filter((d) => d.status === "improving")
    .sort((a, b) => b.deltaPct - a.deltaPct)[0];
  if (topImprover && insights.length < 5) {
    insights.push({
      id: `imp_${topImprover.drillId}`,
      severity: "positive",
      category: "Progress",
      title: `${topImprover.drillName} jumped +${topImprover.deltaPct}%`,
      detail: `Rose from ${topImprover.earlyPct}% to ${topImprover.recentPct}% of target across ${topImprover.sessionCount} sessions.`,
      actionTab: "drills",
      targetSkillId: topImprover.skillId,
      targetDrillId: topImprover.drillId,
    });
  }

  return insights.slice(0, 5);
}
