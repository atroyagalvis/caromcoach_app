import test from "node:test";
import assert from "node:assert/strict";
import type {
  DrillSummary,
  MatchRecord,
  Skill,
  TrainingSession,
} from "../types.ts";
import {
  buildDrillLookup,
  computeCoachInsights,
  computeDrillDeepDive,
  computeDrillMomentum,
  computeErrorCauseAnalytics,
  computeMatchContextBreakdown,
  computeMatchFormAnalytics,
  computePracticeCalendar,
  computePriorityCompliance,
  computeScoringProfile,
  computeSessionTargetRatio,
  computeSkillHealthMatrix,
  computeSkillRadar,
  computeTimeRepartition,
  filterMatchesByScope,
  filterSessionsByScope,
} from "./analytics.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 25, 12, 0, 0);

function makeDrill(
  id: string,
  skillId: string,
  overrides: Partial<DrillSummary> = {}
): DrillSummary {
  return {
    id,
    skillId,
    name: `Drill ${id}`,
    description: "",
    difficulty: "Intermediate",
    evaluationType: "success_rate",
    targetValue: 7,
    attemptsPerSet: 10,
    modalities: ["Libre"],
    hasInstructionImage: false,
    archivedAt: null,
    createdAt: NOW - 120 * DAY_MS,
    ...overrides,
  };
}

function makeSkill(
  id: string,
  name: string,
  priority: number,
  drills: DrillSummary[]
): Skill {
  return {
    id,
    name,
    description: "",
    icon: "🎯",
    priority,
    modalities: ["Libre"],
    archivedAt: null,
    createdAt: NOW - 120 * DAY_MS,
    drills,
  };
}

function makeSession(
  id: string,
  skillId: string,
  drillId: string,
  score: number,
  attempts: number | null,
  daysAgo: number,
  overrides: Partial<TrainingSession> = {}
): TrainingSession {
  return {
    id,
    skillId,
    drillId,
    durationSeconds: 900,
    score,
    attempts,
    errorCauses: [],
    notes: "",
    timestamp: NOW - daysAgo * DAY_MS,
    ...overrides,
  };
}

function makeMatch(
  id: string,
  daysAgo: number,
  overrides: Partial<MatchRecord> = {}
): MatchRecord {
  return {
    id,
    gameModality: "Libre",
    tableSize: "2.8m",
    adversaryName: "Marc",
    adversaryLevel: "Intermediate",
    setsPlayed: 20,
    pointsScored: 40,
    highRun: 10,
    outcome: "Win",
    matchType: "Friendly",
    notes: "",
    timestamp: NOW - daysAgo * DAY_MS,
    ...overrides,
  };
}

test("normalizes target ratios across success_rate, streak, and high_score drills", () => {
  const srDrill = makeDrill("d1", "s1", {
    evaluationType: "success_rate",
    targetValue: 7,
    attemptsPerSet: 10,
  });
  const streakDrill = makeDrill("d2", "s1", {
    evaluationType: "streak",
    targetValue: 10,
    attemptsPerSet: null,
  });
  const hsDrill = makeDrill("d3", "s1", {
    evaluationType: "high_score",
    targetValue: 50,
    attemptsPerSet: null,
  });

  assert.equal(
    Math.round(
      computeSessionTargetRatio(makeSession("x1", "s1", "d1", 7, 10, 1), srDrill) *
        100
    ),
    100
  );
  assert.equal(
    Math.round(
      computeSessionTargetRatio(
        makeSession("x2", "s1", "d2", 5, null, 1),
        streakDrill
      ) * 100
    ),
    50
  );
  assert.equal(
    Math.round(
      computeSessionTargetRatio(
        makeSession("x3", "s1", "d3", 60, null, 1),
        hsDrill
      ) * 100
    ),
    120
  );
});

test("computes priority compliance score accurately (100% when aligned, lower when drifting)", () => {
  const s1 = makeSkill("s1", "Lunettes", 50, [makeDrill("d1", "s1")]);
  const s2 = makeSkill("s2", "Série", 50, [makeDrill("d2", "s2")]);

  // Perfectly balanced 50/50
  const aligned = computePriorityCompliance(
    [s1, s2],
    [
      makeSession("a1", "s1", "d1", 7, 10, 2, { durationSeconds: 1800 }),
      makeSession("a2", "s2", "d2", 7, 10, 1, { durationSeconds: 1800 }),
    ],
    "ALL"
  );
  assert.equal(aligned.complianceScore, 100);

  // Completely skewed 100/0 -> TVD = 50 -> compliance = 50%
  const skewed = computePriorityCompliance(
    [s1, s2],
    [makeSession("a1", "s1", "d1", 7, 10, 1, { durationSeconds: 3600 })],
    "ALL"
  );
  assert.equal(skewed.complianceScore, 50);
  assert.equal(skewed.items[0].skillId, "s2"); // most under-trained first
  assert.equal(skewed.items[0].status, "under");
  assert.equal(skewed.items[1].status, "over");
});

test("computes time repartition slices and weekly buckets", () => {
  const s1 = makeSkill("s1", "Lunettes", 25, [makeDrill("d1", "s1")]);
  const s2 = makeSkill("s2", "Série", 25, [makeDrill("d2", "s2")]);
  const sessions = [
    makeSession("a1", "s1", "d1", 7, 10, 15, { durationSeconds: 1200 }),
    makeSession("a2", "s2", "d2", 7, 10, 2, { durationSeconds: 2400 }),
  ];

  const rep = computeTimeRepartition([s1, s2], sessions, NOW, 6);
  assert.equal(rep.totalMinutes, 60);
  assert.equal(rep.slices[0].skillId, "s2");
  assert.equal(rep.slices[0].sharePct, 66.7);
  assert.ok(rep.weeks.length >= 2);
});

test("classifies skill health quadrants and drill plateau / regression states", () => {
  const dPlateau = makeDrill("d_plat", "s_plat");
  const dRegress = makeDrill("d_reg", "s_reg");
  const dRust = makeDrill("d_rust", "s_rust");
  const dNeglect = makeDrill("d_neg", "s_neg");

  const skills = [
    makeSkill("s_plat", "Rappels de long", 25, [dPlateau]),
    makeSkill("s_reg", "Points d'attente", 15, [dRegress]),
    makeSkill("s_rust", "Prises d'américaine", 20, [dRust]),
    makeSkill("s_neg", "Technique gestuelle", 18, [dNeglect]),
  ];

  const sessions = [
    // Plateau: 6 sessions flat at 3/10 (43% of target 7/10), practiced recently
    makeSession("p1", "s_plat", "d_plat", 3, 10, 25, { errorCauses: ["Conception"] }),
    makeSession("p2", "s_plat", "d_plat", 3, 10, 20, { errorCauses: ["Conception"] }),
    makeSession("p3", "s_plat", "d_plat", 3, 10, 15, { errorCauses: ["Conception"] }),
    makeSession("p4", "s_plat", "d_plat", 3, 10, 10, { errorCauses: ["Conception"] }),
    makeSession("p5", "s_plat", "d_plat", 3, 10, 5, { errorCauses: ["Conception"] }),
    makeSession("p6", "s_plat", "d_plat", 3, 10, 1, { errorCauses: ["Conception"] }),
    // Regression: started 7/10, dropped to 3/10
    makeSession("r1", "s_reg", "d_reg", 7, 10, 20, { errorCauses: ["Mental"] }),
    makeSession("r2", "s_reg", "d_reg", 7, 10, 14),
    makeSession("r3", "s_reg", "d_reg", 3, 10, 6, { errorCauses: ["Mental"] }),
    makeSession("r4", "s_reg", "d_reg", 3, 10, 2, { errorCauses: ["Mental"] }),
    // Rust risk: mastered 8/10 but 25 days ago
    makeSession("u1", "s_rust", "d_rust", 8, 10, 25),
    // Neglected weakness: 3/10 and 30 days ago
    makeSession("n1", "s_neg", "d_neg", 3, 10, 30, { errorCauses: ["Technique"] }),
  ];

  const health = computeSkillHealthMatrix(skills, sessions, "ALL", NOW);
  const byId = new Map(health.map((h) => [h.skillId, h]));
  assert.equal(byId.get("s_plat")?.quadrant, "bottleneck");
  assert.equal(byId.get("s_rust")?.quadrant, "rust_risk");
  assert.equal(byId.get("s_neg")?.quadrant, "neglected");

  const momentum = computeDrillMomentum(skills, sessions, "ALL", NOW);
  const mById = new Map(momentum.map((m) => [m.drillId, m]));
  assert.equal(mById.get("d_plat")?.status, "plateaued");
  assert.equal(mById.get("d_plat")?.topErrorCause, "Conception");
  assert.equal(mById.get("d_reg")?.status, "regressing");

  const errAnalytics = computeErrorCauseAnalytics(skills, sessions);
  assert.equal(errAnalytics.dominantCause, "Conception");
  assert.equal(errAnalytics.totals.Conception, 6);
  assert.equal(errAnalytics.totals.Mental, 3);
  assert.equal(errAnalytics.totals.Technique, 1);

  const insights = computeCoachInsights({
    priorityCompliance: computePriorityCompliance(skills, sessions, "ALL"),
    healthMatrix: health,
    drillMomentum: momentum,
    errorCauses: errAnalytics,
    matchContexts: computeMatchContextBreakdown([]),
  });
  assert.ok(insights.some((i) => i.category === "Regression"));
  assert.ok(insights.some((i) => i.category === "Bottleneck"));
  assert.ok(insights.some((i) => i.category === "Rust Risk"));
});

test("computes match rolling averages, context splits, scoring profile, and practice overlay", () => {
  const d1 = makeDrill("d1", "s1");
  const s1 = makeSkill("s1", "Lunettes", 20, [d1]);
  const lookup = buildDrillLookup([s1]);

  const sessions = [
    makeSession("ses1", "s1", "d1", 7, 10, 4, { durationSeconds: 3600 }),
  ];
  const matches = [
    makeMatch("m1", 20, {
      setsPlayed: 20,
      pointsScored: 40,
      highRun: 12,
      matchType: "Friendly",
      tableSize: "2.8m",
      outcome: "Win",
    }),
    makeMatch("m2", 12, {
      setsPlayed: 25,
      pointsScored: 50,
      highRun: 14,
      matchType: "Friendly",
      tableSize: "2.8m",
      outcome: "Win",
    }),
    makeMatch("m3", 6, {
      setsPlayed: 20,
      pointsScored: 24,
      highRun: 5,
      matchType: "Competition",
      tableSize: "3.1m",
      outcome: "Loss",
    }),
    makeMatch("m4", 2, {
      setsPlayed: 20,
      pointsScored: 28,
      highRun: 7,
      matchType: "Competition",
      tableSize: "3.1m",
      outcome: "Loss",
    }),
  ];

  const scopedSessions = filterSessionsByScope(sessions, lookup, "30d", "Libre", NOW);
  const scopedMatches = filterMatchesByScope(matches, "30d", "Libre", NOW);
  assert.equal(scopedSessions.length, 1);
  assert.equal(scopedMatches.length, 4);

  const form = computeMatchFormAnalytics(scopedMatches, scopedSessions);
  assert.equal(form.wins, 2);
  assert.equal(form.losses, 2);
  assert.equal(form.winRatePct, 50);
  assert.equal(form.series[3].prior7dPracticeHours, 1);

  const ctx = computeMatchContextBreakdown(scopedMatches);
  const friendly = ctx.byMatchType.find((b) => b.label === "Friendly");
  const comp = ctx.byMatchType.find((b) => b.label === "Competition");
  assert.equal(friendly?.average, 2);
  assert.equal(comp?.average, 1.3);

  const profile = computeScoringProfile(scopedMatches);
  assert.equal(profile.points.length, 4);
  assert.ok(profile.medianAverage > 0);

  const cal = computePracticeCalendar(sessions, matches, NOW, 6);
  assert.equal(cal.totalSessions, 1);
  assert.equal(cal.totalMatches, 4);

  const radar = computeSkillRadar([s1], sessions, "30d", "ALL", NOW);
  assert.equal(radar.bySkill.length, 1);

  const deep = computeDrillDeepDive(sessions, d1);
  assert.equal(deep.targetLineValue, 70);
  assert.equal(deep.series.length, 1);
});
