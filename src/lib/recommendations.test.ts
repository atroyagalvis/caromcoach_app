import test from "node:test";
import assert from "node:assert/strict";
import { getOfflineRecommendations } from "./recommendations.ts";
import type { DrillSummary, Skill, TrainingSession } from "../types.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 5, 15, 12, 0, 0);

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
    targetValue: 10,
    attemptsPerSet: 10,
    hasInstructionImage: false,
    createdAt: NOW - 60 * DAY_MS,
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
    createdAt: NOW - 60 * DAY_MS,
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
  durationSeconds = 600
): TrainingSession {
  return {
    id,
    skillId,
    drillId,
    durationSeconds,
    score,
    attempts,
    notes: "",
    timestamp: NOW - daysAgo * DAY_MS,
  };
}

test("returns empty array when no drills exist", () => {
  const recs = getOfflineRecommendations([], [], { now: NOW });
  assert.deepEqual(recs, []);
});

test("avoids immediately repeating last drill when score > 0", () => {
  const skills = [
    makeSkill("s1", "Rappel long", 20, [
      makeDrill("d1", "s1"),
      makeDrill("d2", "s1"),
    ]),
    makeSkill("s2", "Série", 18, [makeDrill("d3", "s2")]),
  ];
  const history = [
    makeSession("h1", "s1", "d1", 4, 10, 0.01), // just finished with 4/10
  ];

  const recs = getOfflineRecommendations(skills, history, { now: NOW });
  assert.equal(recs.length, 3);
  assert.notEqual(recs[0].drillId, "d1");
});

test("recommends retrying immediately when last drill scored 0", () => {
  const skills = [
    makeSkill("s1", "Rappel long", 20, [
      makeDrill("d1", "s1"),
      makeDrill("d2", "s1"),
    ]),
    makeSkill("s2", "Série", 10, [makeDrill("d3", "s2")]),
  ];
  const history = [makeSession("h1", "s1", "d1", 0, 10, 0.01)];

  const recs = getOfflineRecommendations(skills, history, { now: NOW });
  assert.equal(recs[0].drillId, "d1");
  assert.equal(recs[0].tag, "retry");
});

test("prioritizes low-mastery high-priority drill over low-priority drill", () => {
  const skills = [
    makeSkill("s_high", "Prises americaine", 20, [makeDrill("d_weak", "s_high")]),
    makeSkill("s_low", "Gestuelle", 2, [makeDrill("d_low_prio", "s_low")]),
  ];
  const history = [
    makeSession("h1", "s_high", "d_weak", 2, 10, 3),
    makeSession("h2", "s_low", "d_low_prio", 2, 10, 3),
  ];

  const recs = getOfflineRecommendations(skills, history, { now: NOW });
  assert.equal(recs[0].drillId, "d_weak");
  assert.equal(recs[0].tag, "progression");
  assert.equal(recs[0].durationMinutes, 20);
});

test("surfaces overdue mastered drill as maintenance refresher in top 3", () => {
  const skills = [
    makeSkill("s1", "Rappel long", 20, [
      makeDrill("d_weak1", "s1"),
      makeDrill("d_weak2", "s1"),
    ]),
    makeSkill("s2", "Billes en lunette", 20, [
      makeDrill("d_weak3", "s2"),
      makeDrill("d_mastered", "s2"),
    ]),
  ];
  const history = [
    makeSession("h1", "s1", "d_weak1", 3, 10, 2),
    makeSession("h2", "s1", "d_weak2", 4, 10, 2),
    makeSession("h3", "s2", "d_weak3", 4, 10, 2),
    makeSession("h4", "s2", "d_mastered", 9, 10, 21), // 90% mastered, 21 days ago
  ];

  const recs = getOfflineRecommendations(skills, history, { now: NOW });
  assert.equal(recs.length, 3);
  const maintenanceRec = recs.find((r) => r.drillId === "d_mastered");
  assert.ok(maintenanceRec, "expected overdue mastered drill in top 3");
  assert.equal(maintenanceRec.tag, "maintenance");
  assert.equal(maintenanceRec.durationMinutes, 10);
});

test("diversifies recommendations across skills rather than picking all from one", () => {
  const skills = [
    makeSkill("s1", "Rappel long", 20, [
      makeDrill("d1", "s1"),
      makeDrill("d2", "s1"),
      makeDrill("d3", "s1"),
    ]),
    makeSkill("s2", "Rappel large", 18, [makeDrill("d4", "s2")]),
  ];
  const history = [
    makeSession("h1", "s1", "d1", 3, 10, 3),
    makeSession("h2", "s1", "d2", 3, 10, 3),
    makeSession("h3", "s1", "d3", 3, 10, 3),
    makeSession("h4", "s2", "d4", 4, 10, 3),
  ];

  const recs = getOfflineRecommendations(skills, history, { now: NOW });
  const uniqueSkills = new Set(recs.map((r) => r.skillId));
  assert.ok(uniqueSkills.size >= 2, "expected drills from at least 2 skills");
});

test("supports streak and high_score evaluation types", () => {
  const skills = [
    makeSkill("s1", "Série", 20, [
      makeDrill("d_streak", "s1", {
        evaluationType: "streak",
        targetValue: 20,
        attemptsPerSet: null,
      }),
      makeDrill("d_high", "s1", {
        evaluationType: "high_score",
        targetValue: 50,
        attemptsPerSet: null,
      }),
    ]),
  ];
  const history = [
    makeSession("h1", "s1", "d_streak", 18, null, 2), // 90% mastered
    makeSession("h2", "s1", "d_high", 10, null, 3), // 20% mastery
  ];

  const recs = getOfflineRecommendations(skills, history, { now: NOW });
  assert.equal(recs[0].drillId, "d_high");
});
