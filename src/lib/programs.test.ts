import test from "node:test";
import assert from "node:assert/strict";
import {
  computeProgramObjectivesProgress,
  getSkillTargetMasteryThreshold,
  projectSkillsForProgram,
} from "./programs.ts";
import type {
  DrillSummary,
  MatchRecord,
  Skill,
  TrainingProgram,
  TrainingSession,
} from "../types.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 6, 10, 12, 0, 0);

function makeDrill(
  id: string,
  skillId: string,
  modalities: string[]
): DrillSummary {
  return {
    id,
    skillId,
    name: `Drill ${id}`,
    description: "",
    difficulty: "Intermediate",
    evaluationType: "success_rate",
    targetValue: 8,
    attemptsPerSet: 10,
    modalities,
    hasInstructionImage: false,
    archivedAt: null,
    createdAt: NOW - 30 * DAY_MS,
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
    modalities: [],
    archivedAt: null,
    createdAt: NOW - 30 * DAY_MS,
    drills,
  };
}

test("projectSkillsForProgram filters skills, overrides priority, and scopes drills by discipline", () => {
  const skills = [
    makeSkill("skl_geste", "Technique gestuelle", 10, [
      makeDrill("d_both", "skl_geste", ["Libre", "3 bandes"]),
      makeDrill("d_libre_only", "skl_geste", ["Libre"]),
    ]),
    makeSkill("skl_am", "Prises américaine", 25, [
      makeDrill("d_am", "skl_am", ["Libre"]),
    ]),
    makeSkill("skl_3b", "Naturels 3 bandes", 15, [
      makeDrill("d_3b", "skl_3b", ["3 bandes"]),
    ]),
  ];

  const program3b: TrainingProgram = {
    id: "prg_3b",
    name: "3 Bandes — Fondamentaux",
    discipline: "3 bandes",
    description: "",
    goalNotes: "",
    weeklyMinutesTarget: 180,
    targetMatchAverage: 0.6,
    targetHighRun: 5,
    isActive: true,
    archivedAt: null,
    createdAt: NOW,
    skills: [
      { skillId: "skl_geste", priority: 30, targetMasteryPct: 80, sortOrder: 0 },
      { skillId: "skl_3b", priority: 20, targetMasteryPct: 75, sortOrder: 1 },
    ],
  };

  const projected = projectSkillsForProgram(skills, program3b);
  assert.equal(projected.length, 2);
  assert.equal(projected[0].id, "skl_geste");
  assert.equal(projected[0].priority, 30);
  assert.deepEqual(
    projected[0].drills.map((d) => d.id),
    ["d_both"]
  );
  assert.equal(projected[1].id, "skl_3b");
  assert.equal(projected[1].priority, 20);
  assert.equal(getSkillTargetMasteryThreshold(program3b, "skl_3b"), 0.75);
});

test("projectSkillsForProgram returns original skills unchanged when program is null", () => {
  const skills = [
    makeSkill("skl_1", "Skill 1", 12, [makeDrill("d1", "skl_1", ["Libre"])]),
  ];
  assert.equal(projectSkillsForProgram(skills, null), skills);
});

test("computeProgramObjectivesProgress tracks weekly practice, match goals, and skill mastery", () => {
  const skills = [
    makeSkill("skl_1", "Rappel long", 20, [
      makeDrill("d1", "skl_1", ["Libre"]),
    ]),
    makeSkill("skl_2", "Série", 15, [makeDrill("d2", "skl_2", ["Libre"])]),
  ];

  const program: TrainingProgram = {
    id: "prg_libre",
    name: "Libre — Saison",
    discipline: "Libre",
    description: "",
    goalNotes: "Reach 2.5 avg",
    weeklyMinutesTarget: 120,
    targetMatchAverage: 2.5,
    targetHighRun: 25,
    isActive: true,
    archivedAt: null,
    createdAt: NOW - 20 * DAY_MS,
    skills: [
      { skillId: "skl_1", priority: 20, targetMasteryPct: 80, sortOrder: 0 },
      { skillId: "skl_2", priority: 15, targetMasteryPct: 85, sortOrder: 1 },
    ],
  };

  const sessions: TrainingSession[] = [
    {
      id: "s1",
      skillId: "skl_1",
      drillId: "d1",
      durationSeconds: 3600, // 60 min (within 7d)
      score: 8, // 100% of target 8/10 -> on target (>= 80%)
      attempts: 10,
      errorCauses: [],
      notes: "",
      timestamp: NOW - 2 * DAY_MS,
    },
    {
      id: "s2",
      skillId: "skl_2",
      drillId: "d2",
      durationSeconds: 1800, // 30 min (within 7d)
      score: 4, // 50% of target 8/10 -> below 85%
      attempts: 10,
      errorCauses: [],
      notes: "",
      timestamp: NOW - 1 * DAY_MS,
    },
    {
      id: "s3_old",
      skillId: "skl_1",
      drillId: "d1",
      durationSeconds: 3600, // older than 7d
      score: 8,
      attempts: 10,
      errorCauses: [],
      notes: "",
      timestamp: NOW - 15 * DAY_MS,
    },
  ];

  const matches: MatchRecord[] = [
    {
      id: "m1",
      gameModality: "Libre",
      tableSize: "2.8m",
      adversaryName: "Paul",
      adversaryLevel: "Advanced",
      setsPlayed: 20,
      pointsScored: 60, // 3.00 avg
      highRun: 28,
      outcome: "Win",
      matchType: "Competition",
      notes: "",
      timestamp: NOW - 3 * DAY_MS,
    },
    {
      id: "m2_3b",
      gameModality: "3 bandes",
      tableSize: "3.1m",
      adversaryName: "Marc",
      adversaryLevel: "Advanced",
      setsPlayed: 40,
      pointsScored: 15,
      highRun: 3,
      outcome: "Loss",
      matchType: "Friendly",
      notes: "",
      timestamp: NOW - 1 * DAY_MS,
    },
  ];

  const progress = computeProgramObjectivesProgress(
    program,
    skills,
    sessions,
    matches,
    NOW
  );

  assert.equal(progress.weeklyPracticeMinutes, 90);
  assert.equal(progress.weeklyProgressPct, 75);
  assert.equal(progress.recentMatchAverage, 3.0);
  assert.equal(progress.matchAverageOnTarget, true);
  assert.equal(progress.bestHighRun, 28);
  assert.equal(progress.highRunOnTarget, true);
  assert.equal(progress.skillsTotal, 2);
  assert.equal(progress.skillsOnTarget, 1);
});
