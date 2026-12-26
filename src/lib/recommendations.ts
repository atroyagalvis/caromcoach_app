import type {
  DrillRecommendation,
  DrillSummary,
  RecommendationTag,
  Skill,
  TrainingSession,
} from "../types.ts";
import { drillMatchesModality } from "./stats.ts";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const RECENT_WINDOW_DAYS = 14;
const MASTERY_THRESHOLD = 0.85;
const MAINTENANCE_DAYS = 14;
const RECENT_SESSIONS_WINDOW = 5;
const RECENCY_DECAY = 0.65;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function sessionNormalizedPerformance(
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
      drill.targetValue < drill.attemptsPerSet
        ? drill.targetValue / drill.attemptsPerSet
        : 1;
    return clamp(rawRate / targetRate, 0, 1);
  }
  const target = Math.max(1, drill.targetValue);
  return clamp(session.score / target, 0, 1);
}

function computeWeightedMastery(
  drillSessionsDesc: TrainingSession[],
  drill: DrillSummary
): number | null {
  if (drillSessionsDesc.length === 0) return null;
  const slice = drillSessionsDesc.slice(0, RECENT_SESSIONS_WINDOW);
  let weightedSum = 0;
  let weightTotal = 0;

  for (let i = 0; i < slice.length; i++) {
    const w = Math.pow(RECENCY_DECAY, i);
    weightedSum += sessionNormalizedPerformance(slice[i], drill) * w;
    weightTotal += w;
  }

  return weightTotal > 0 ? weightedSum / weightTotal : null;
}

interface CandidateDrill {
  skill: Skill;
  drill: DrillSummary;
  mastery: number | null;
  daysSinceLast: number | null;
  isImmediateRetryZero: boolean;
  isOverdueMaintenance: boolean;
  compositeScore: number;
  durationMinutes: number;
  tag: RecommendationTag;
  reason: string;
}

/**
 * Deterministic offline drill recommendation engine designed to maximize
 * overall carom progression across skills and drills.
 *
 * Excludes archived skills/drills and any drill missing a mandatory modality tag.
 */
export function getOfflineRecommendations(
  skills: Skill[],
  history: TrainingSession[],
  options: {
    count?: number;
    now?: number;
    modality?: string | null;
    skillId?: string | null;
    sessionDrillIds?: string[];
    masteryThreshold?: number;
  } = {}
): DrillRecommendation[] {
  const count = options.count ?? 3;
  const now = options.now ?? Date.now();
  const modality = options.modality ?? null;
  const masteryThreshold = options.masteryThreshold ?? MASTERY_THRESHOLD;
  const scopedSkillId = options.skillId ?? null;
  const sessionDrillIds = options.sessionDrillIds ?? [];
  const sessionDrillSet = new Set(sessionDrillIds);
  const lastSessionDrillId =
    sessionDrillIds.length > 0
      ? sessionDrillIds[sessionDrillIds.length - 1]
      : null;

  const allPairs: Array<{ skill: Skill; drill: DrillSummary }> = [];
  const activeSkillsSet = new Set<Skill>();

  for (const skill of skills) {
    if (skill.archivedAt !== null) continue;
    if (scopedSkillId && skill.id !== scopedSkillId) continue;
    for (const drill of skill.drills) {
      if (drill.archivedAt !== null) continue;
      if (!drillMatchesModality(drill, modality)) continue;
      allPairs.push({ skill, drill });
      activeSkillsSet.add(skill);
    }
  }
  if (allPairs.length === 0 || count <= 0) {
    return [];
  }

  // Sort history newest-first without mutating caller input
  const sortedHistory = history
    .slice()
    .sort((a, b) => b.timestamp - a.timestamp);
  const mostRecentSession = sortedHistory[0] ?? null;

  // Group sessions by drill (newest-first) and track recent practice time per skill
  const sessionsByDrill = new Map<string, TrainingSession[]>();
  const recentSkillSeconds = new Map<string, number>();
  let totalRecentSeconds = 0;
  const recentCutoff = now - RECENT_WINDOW_DAYS * MS_PER_DAY;

  for (const s of sortedHistory) {
    const list = sessionsByDrill.get(s.drillId);
    if (list) {
      list.push(s);
    } else {
      sessionsByDrill.set(s.drillId, [s]);
    }
    if (s.timestamp >= recentCutoff) {
      const dur = Math.max(60, s.durationSeconds || 0);
      recentSkillSeconds.set(
        s.skillId,
        (recentSkillSeconds.get(s.skillId) ?? 0) + dur
      );
      totalRecentSeconds += dur;
    }
  }

  // Compute priority weights across active skills (those that have >= 1 eligible drill)
  const activeSkills = Array.from(activeSkillsSet);
  const totalPriority = activeSkills.reduce(
    (sum, s) => sum + Math.max(1, s.priority),
    0
  );
  const maxPriority = Math.max(
    1,
    ...activeSkills.map((s) => Math.max(1, s.priority))
  );

  const skillWeightMap = new Map<
    string,
    { weight: number; isUnderTrained: boolean; priorityNorm: number }
  >();

  for (const skill of activeSkills) {
    const priority = Math.max(1, skill.priority);
    const priorityNorm = priority / maxPriority;
    const baseWeight = 0.5 + priorityNorm;

    let allocationBoost = 1.0;
    let isUnderTrained = false;
    if (totalRecentSeconds > 0 && totalPriority > 0) {
      const targetShare = priority / totalPriority;
      const actualShare =
        (recentSkillSeconds.get(skill.id) ?? 0) / totalRecentSeconds;
      const deficit = Math.max(0, targetShare - actualShare);
      if (deficit > 0.05) {
        isUnderTrained = true;
        allocationBoost =
          1 + clamp(deficit / Math.max(targetShare, 0.05), 0, 1) * 0.4;
      }
    }

    skillWeightMap.set(skill.id, {
      weight: baseWeight * allocationBoost,
      isUnderTrained,
      priorityNorm,
    });
  }

  const candidates: CandidateDrill[] = [];

  for (const { skill, drill } of allPairs) {
    const drillSessions = sessionsByDrill.get(drill.id) ?? [];
    const mastery = computeWeightedMastery(drillSessions, drill);
    const lastTs = drillSessions[0]?.timestamp ?? null;
    const daysSinceLast =
      lastTs !== null ? Math.max(0, (now - lastTs) / MS_PER_DAY) : null;

    const isMostRecent =
      mostRecentSession !== null && mostRecentSession.drillId === drill.id;
    const isSameDayRepeat =
      isMostRecent && daysSinceLast !== null && daysSinceLast < 1;
    const isImmediateRetryZero =
      isSameDayRepeat && mostRecentSession.score === 0;

    let headroom: number;
    let isMastered = false;
    if (mastery === null) {
      headroom = 0.72;
    } else if (mastery >= masteryThreshold) {
      isMastered = true;
      headroom = 0.15;
    } else {
      headroom = clamp(1 - mastery, 0.18, 1);
    }

    const doneInCurrentSession = sessionDrillSet.has(drill.id);
    const isLastInCurrentSession = lastSessionDrillId === drill.id;

    let recencyMultiplier = 1.0;
    let isOverdueMaintenance = false;

    if (isImmediateRetryZero) {
      recencyMultiplier = 1.3;
    } else if (isLastInCurrentSession) {
      recencyMultiplier = 0.08;
    } else if (doneInCurrentSession) {
      recencyMultiplier = 0.18;
    } else if (isSameDayRepeat) {
      recencyMultiplier = 0.15;
    } else if (daysSinceLast !== null) {
      if (daysSinceLast < 1) {
        recencyMultiplier = 0.6;
      } else if (isMastered) {
        if (daysSinceLast >= MAINTENANCE_DAYS) {
          isOverdueMaintenance = true;
          const overdueWeeks = (daysSinceLast - MAINTENANCE_DAYS) / 14;
          recencyMultiplier = 1.5 + clamp(overdueWeeks, 0, 1.5);
        } else {
          recencyMultiplier = 0.5 + (daysSinceLast / MAINTENANCE_DAYS) * 0.4;
        }
      } else {
        recencyMultiplier = 1 + clamp(daysSinceLast / 10, 0, 1.5) * 0.35;
      }
    }

    const skillMeta = skillWeightMap.get(skill.id) ?? {
      weight: 1,
      isUnderTrained: false,
      priorityNorm: 0.5,
    };

    const urgency = isImmediateRetryZero
      ? 1.0
      : mastery !== null && !isMastered
        ? 0.5 + (1 - mastery) * 0.5
        : isOverdueMaintenance
          ? 0.7
          : 0.45;

    const compositeScore =
      skillMeta.weight * (0.65 * headroom + 0.35 * urgency) * recencyMultiplier;

    let tag: RecommendationTag;
    let durationMinutes: number;
    let reason: string;

    if (isImmediateRetryZero) {
      tag = "retry";
      durationMinutes = 15;
      reason = "Retry after a 0 score to lock in your baseline";
    } else if (doneInCurrentSession && allPairs.length === 1) {
      tag = isMastered ? "maintenance" : "progression";
      durationMinutes = 15;
      reason = `Only active drill in ${skill.name} — run another set`;
    } else if (doneInCurrentSession) {
      tag = isMastered ? "maintenance" : "progression";
      durationMinutes = 15;
      reason = `Already practiced this session — repeat for reinforcement`;
    } else if (isOverdueMaintenance && daysSinceLast !== null) {
      tag = "maintenance";
      durationMinutes = 10;
      const pct = Math.round((mastery ?? 0.9) * 100);
      reason = `Maintenance check — ${pct}% mastery, last practiced ${Math.round(daysSinceLast)}d ago`;
    } else if (mastery === null) {
      tag = "explore";
      durationMinutes = 15;
      reason = skillMeta.isUnderTrained
        ? `Untrained drill in under-practiced ${skill.name}`
        : `Untrained drill in ${skillMeta.priorityNorm >= 0.75 ? "high-priority " : ""}${skill.name}`;
    } else if (!isMastered) {
      tag = "progression";
      durationMinutes = mastery < 0.5 ? 20 : 15;
      const pct = Math.round(mastery * 100);
      if (skillMeta.isUnderTrained) {
        reason = `${pct}% recent mastery in under-trained ${skill.name}`;
      } else if (daysSinceLast !== null && daysSinceLast >= 7) {
        reason = `${pct}% mastery & ${Math.round(daysSinceLast)}d since last session`;
      } else {
        reason = `${pct}% recent mastery — high progression upside`;
      }
    } else {
      tag = "maintenance";
      durationMinutes = 10;
      reason = `Keep ${Math.round(mastery * 100)}% mastery sharp`;
    }

    candidates.push({
      skill,
      drill,
      mastery,
      daysSinceLast,
      isImmediateRetryZero,
      isOverdueMaintenance,
      compositeScore,
      durationMinutes,
      tag,
      reason,
    });
  }

  const selected: CandidateDrill[] = [];
  const remaining = candidates.slice();
  const skillPickCounts = new Map<string, number>();

  while (selected.length < count && remaining.length > 0) {
    const isFinalSlot = count >= 3 && selected.length === count - 1;
    const hasMaintenance = selected.some((c) => c.tag === "maintenance");

    let bestIndex = 0;
    let bestEffectiveScore = -1;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const priorPicks = skillPickCounts.get(cand.skill.id) ?? 0;
      const diversityFactor = Math.pow(0.7, priorPicks);

      let slotBoost = 1.0;
      if (isFinalSlot && !hasMaintenance && cand.isOverdueMaintenance) {
        slotBoost = 1.6;
      }

      const effectiveScore = cand.compositeScore * diversityFactor * slotBoost;
      if (
        effectiveScore > bestEffectiveScore ||
        (effectiveScore === bestEffectiveScore &&
          cand.drill.id < remaining[bestIndex].drill.id)
      ) {
        bestEffectiveScore = effectiveScore;
        bestIndex = i;
      }
    }

    const [picked] = remaining.splice(bestIndex, 1);
    selected.push(picked);
    skillPickCounts.set(
      picked.skill.id,
      (skillPickCounts.get(picked.skill.id) ?? 0) + 1
    );
  }

  return selected.map((c) => ({
    drillId: c.drill.id,
    skillId: c.skill.id,
    drillName: c.drill.name,
    skillName: c.skill.name,
    skillIcon: c.skill.icon,
    durationMinutes: c.durationMinutes,
    reason: c.reason,
    tag: c.tag,
    score: Number(c.compositeScore.toFixed(3)),
  }));
}

/**
 * Recommends the next most appropriate drill(s) strictly within a single
 * skill during an active skill training session.
 */
export function getNextDrillForSkill(
  skills: Skill[],
  history: TrainingSession[],
  skillId: string,
  options: {
    count?: number;
    now?: number;
    modality?: string | null;
    sessionDrillIds?: string[];
    masteryThreshold?: number;
  } = {}
): DrillRecommendation[] {
  return getOfflineRecommendations(skills, history, {
    count: options.count ?? 3,
    now: options.now,
    modality: options.modality ?? null,
    skillId,
    sessionDrillIds: options.sessionDrillIds ?? [],
    masteryThreshold: options.masteryThreshold,
  });
}
