import test from "node:test";
import assert from "node:assert/strict";
import {
  getNextDrillForSkill,
  getOfflineRecommendations,
} from "./recommendations.ts";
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
    modalities: ["Libre"],
    hasInstructionImage: false,
    archivedAt: null,
    createdAt: NOW - 60 * DAY_MS,
    ...overrides,
  };
}

function makeSkill(
  id: string,
  name: string,
  priority: number,
  drills: DrillSummary[],
  overrides: Partial<Skill> = {}
): Skill {
  return {
    id,
    name,
    description: "",
    icon: "🎯",
    priority,
    modalities: ["Libre"],
    archivedAt: null,
    createdAt: NOW - 60 * DAY_MS,
    drills,
    ...overrides,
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
    errorCauses: [],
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
  const history = [makeSession("h1", "s1", "d1", 4, 10, 0.01)];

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
    makeSkill("s_high", "Prises americaine", 20, [
      makeDrill("d_weak", "s_high"),
    ]),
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
    makeSession("h4", "s2", "d_mastered", 9, 10, 21),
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
    makeSession("h1", "s1", "d_streak", 18, null, 2),
    makeSession("h2", "s1", "d_high", 10, null, 3),
  ];

  const recs = getOfflineRecommendations(skills, history, { now: NOW });
  assert.equal(recs[0].drillId, "d_high");
});

test("excludes archived skills, archived drills, and drills missing mandatory modality tags", () => {
  const skills = [
    makeSkill(
      "s_archived",
      "Archived Skill",
      30,
      [makeDrill("d_in_archived", "s_archived")],
      { archivedAt: NOW - DAY_MS }
    ),
    makeSkill("s_active", "Active Skill", 10, [
      makeDrill("d_archived", "s_active", { archivedAt: NOW - DAY_MS }),
      makeDrill("d_untagged", "s_active", { modalities: [] }),
      makeDrill("d_valid_3b", "s_active", { modalities: ["3 bandes"] }),
      makeDrill("d_valid_libre", "s_active", { modalities: ["Libre"] }),
    ]),
  ];

  const allRecs = getOfflineRecommendations(skills, [], { now: NOW });
  assert.deepEqual(
    allRecs.map((r) => r.drillId).sort(),
    ["d_valid_3b", "d_valid_libre"]
  );

  const threeBandesRecs = getOfflineRecommendations(skills, [], {
    now: NOW,
    modality: "3 bandes",
  });
  assert.deepEqual(
    threeBandesRecs.map((r) => r.drillId),
    ["d_valid_3b"]
  );
});

test("getNextDrillForSkill stays strictly inside the current skill and rotates unpracticed drills", () => {
  const skills = [
    makeSkill("s1", "Rappel long", 20, [
      makeDrill("d1", "s1"),
      makeDrill("d2", "s1"),
      makeDrill("d3", "s1"),
    ]),
    makeSkill("s2", "Série", 30, [makeDrill("d_other", "s2")]),
  ];
  const history = [
    makeSession("h1", "s1", "d1", 5, 10, 0.01),
    makeSession("h2", "s1", "d2", 4, 10, 0.005),
  ];

  const recs = getNextDrillForSkill(skills, history, "s1", {
    now: NOW,
    sessionDrillIds: ["d1", "d2"],
  });

  assert.equal(recs.length, 3);
  assert.ok(recs.every((r) => r.skillId === "s1"));
  assert.equal(recs[0].drillId, "d3");
});

test("getNextDrillForSkill proposes immediate retry on 0 score even when other drills exist", () => {
  const skills = [
    makeSkill("s1", "Rappel long", 20, [
      makeDrill("d1", "s1"),
      makeDrill("d2", "s1"),
    ]),
  ];
  const history = [makeSession("h1", "s1", "d1", 0, 10, 0.001)];

  const recs = getNextDrillForSkill(skills, history, "s1", {
    now: NOW,
    sessionDrillIds: ["d1"],
  });

  assert.equal(recs[0].drillId, "d1");
  assert.equal(recs[0].tag, "retry");
});

test("getNextDrillForSkill gracefully falls back when skill has only one drill", () => {
  const skills = [makeSkill("s1", "Solo Skill", 20, [makeDrill("d1", "s1")])];
  const history = [makeSession("h1", "s1", "d1", 6, 10, 0.002)];

  const recs = getNextDrillForSkill(skills, history, "s1", {
    now: NOW,
    sessionDrillIds: ["d1"],
  });

  assert.equal(recs.length, 1);
  assert.equal(recs[0].drillId, "d1");
  assert.match(recs[0].reason, /Only active drill/);
});
