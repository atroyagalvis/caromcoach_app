import test from "node:test";
import assert from "node:assert/strict";
import {
  buildExportBundle,
  parseAndValidateImport,
  serializeBundle,
} from "./transfer.ts";
import { drillHasModality, drillMatchesModality } from "./stats.ts";
import type { DrillSummary, MatchRecord, Skill, TrainingSession } from "../types.ts";

const NOW = Date.UTC(2026, 5, 15, 12, 0, 0);

function makeExistingSkill(): Skill {
  const drill: DrillSummary = {
    id: "drl_1",
    skillId: "skl_1",
    name: "Corner Return",
    description: "Existing drill",
    difficulty: "Intermediate",
    evaluationType: "success_rate",
    targetValue: 7,
    attemptsPerSet: 10,
    modalities: ["Libre"],
    hasInstructionImage: true,
    archivedAt: null,
    createdAt: NOW,
  };
  return {
    id: "skl_1",
    name: "Rappel long",
    description: "",
    icon: "🎱",
    priority: 20,
    modalities: ["Libre"],
    archivedAt: null,
    createdAt: NOW,
    drills: [drill],
  };
}

test("ignores drills without mandatory modality tags and reports warnings", () => {
  const raw = JSON.stringify({
    schema: "caromcoach",
    version: 1,
    kind: "syllabus",
    skills: [
      {
        name: "Rappel long",
        modalities: ["Libre"],
        drills: [
          {
            name: "Valid Drill",
            evaluationType: "success_rate",
            targetValue: 7,
            attemptsPerSet: 10,
            modalities: ["Libre", "Cadre 47/2"],
          },
          {
            name: "Missing Modalities Drill",
            evaluationType: "streak",
            targetValue: 5,
          },
          {
            name: "Empty Modalities Drill",
            evaluationType: "high_score",
            targetValue: 20,
            modalities: [],
          },
        ],
      },
    ],
  });

  const result = parseAndValidateImport(raw, [], [], []);
  assert.equal(result.ok, true);
  assert.equal(result.bundle?.skills.length, 1);
  assert.equal(result.bundle?.skills[0].drills.length, 1);
  assert.equal(result.bundle?.skills[0].drills[0].name, "Valid Drill");
  assert.equal(result.preview?.newDrills, 1);
  assert.equal(result.preview?.ignoredDrills, 2);
  assert.equal(result.warnings.length, 2);
  assert.match(result.warnings[0], /Missing Modalities Drill/);
  assert.match(result.warnings[1], /Empty Modalities Drill/);
});

test("computes accurate merge preview matching by name or id", () => {
  const existing = [makeExistingSkill()];
  const raw = JSON.stringify({
    skills: [
      {
        name: "Rappel long",
        drills: [
          {
            name: "corner return", // case-insensitive match with existing drill
            difficulty: "Advanced",
            evaluationType: "success_rate",
            targetValue: 8,
            attemptsPerSet: 10,
            modalities: ["Libre"],
          },
          {
            name: "Brand New Drill",
            evaluationType: "streak",
            targetValue: 10,
            modalities: ["3 bandes"],
          },
        ],
      },
      {
        name: "Billes en lunette",
        drills: [
          {
            name: "Lunette basique",
            evaluationType: "success_rate",
            targetValue: 6,
            attemptsPerSet: 10,
            modalities: ["Libre"],
          },
        ],
      },
    ],
  });

  const result = parseAndValidateImport(raw, existing, [], []);
  assert.equal(result.ok, true);
  assert.equal(result.preview?.updatedSkills, 1);
  assert.equal(result.preview?.newSkills, 1);
  assert.equal(result.preview?.updatedDrills, 1);
  assert.equal(result.preview?.newDrills, 2);
  assert.equal(result.preview?.ignoredDrills, 0);
});

test("rejects invalid JSON and invalid enum fields with readable errors", () => {
  const badSyntax = parseAndValidateImport("{not json", [], [], []);
  assert.equal(badSyntax.ok, false);
  assert.match(badSyntax.errors[0], /Invalid JSON syntax/);

  const badDifficulty = parseAndValidateImport(
    JSON.stringify({
      skills: [
        {
          name: "Test",
          drills: [
            {
              name: "Bad Diff",
              difficulty: "Expert",
              modalities: ["Libre"],
            },
          ],
        },
      ],
    }),
    [],
    [],
    []
  );
  assert.equal(badDifficulty.ok, false);
  assert.match(badDifficulty.errors[0], /invalid difficulty/i);
});

test("round-trips full backup bundle with sessions and matches", () => {
  const sessions: TrainingSession[] = [
    {
      id: "ses_1",
      skillId: "skl_1",
      drillId: "drl_1",
      durationSeconds: 300,
      score: 8,
      attempts: 10,
      errorCauses: ["Technique", "Conception"],
      notes: "Good stroke",
      timestamp: NOW,
    },
  ];
  const matches: MatchRecord[] = [
    {
      id: "mat_1",
      gameModality: "Libre",
      tableSize: "2.8m",
      adversaryName: "Jean",
      adversaryLevel: "Advanced",
      setsPlayed: 15,
      pointsScored: 45,
      highRun: 12,
      outcome: "Win",
      matchType: "Competition",
      notes: "",
      timestamp: NOW,
    },
  ];

  const bundle = buildExportBundle({
    kind: "full_backup",
    skills: [
      {
        id: "skl_1",
        name: "Rappel long",
        description: "",
        icon: "🎱",
        priority: 20,
        modalities: ["Libre"],
        archivedAt: null,
        drills: [
          {
            id: "drl_1",
            name: "Corner Return",
            description: "",
            difficulty: "Intermediate",
            evaluationType: "success_rate",
            targetValue: 7,
            attemptsPerSet: 10,
            modalities: ["Libre"],
            archivedAt: null,
          },
        ],
      },
    ],
    sessions,
    matches,
  });

  const text = serializeBundle(bundle);
  const parsed = parseAndValidateImport(text, [], [], []);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.bundle?.kind, "full_backup");
  assert.equal(parsed.bundle?.sessions.length, 1);
  assert.deepEqual(parsed.bundle?.sessions[0].errorCauses, [
    "Technique",
    "Conception",
  ]);
  assert.equal(parsed.bundle?.matches.length, 1);
  assert.equal(parsed.bundle?.matches[0].outcome, "Win");
  assert.equal(parsed.bundle?.matches[0].matchType, "Competition");
  assert.equal(parsed.preview?.newSessions, 1);
  assert.equal(parsed.preview?.newMatches, 1);
});

test("modality helpers strictly require non-empty drill modalities", () => {
  assert.equal(drillHasModality({ modalities: [] }), false);
  assert.equal(drillMatchesModality({ modalities: [] }, "ALL"), false);
  assert.equal(drillMatchesModality({ modalities: [] }, "Libre"), false);
  assert.equal(drillMatchesModality({ modalities: ["3 bandes"] }, "ALL"), true);
  assert.equal(
    drillMatchesModality({ modalities: ["3 bandes"] }, "3 bandes"),
    true
  );
  assert.equal(
    drillMatchesModality({ modalities: ["3 bandes"] }, "Libre"),
    false
  );
});

test("round-trips optional training programs in syllabus & backup bundles", () => {
  const bundle = buildExportBundle({
    kind: "syllabus",
    skills: [
      {
        id: "skl_1",
        name: "Rappel long",
        description: "",
        icon: "🎱",
        priority: 20,
        modalities: ["Libre"],
        drills: [
          {
            id: "drl_1",
            name: "Corner Return",
            description: "",
            difficulty: "Intermediate",
            evaluationType: "success_rate",
            targetValue: 7,
            attemptsPerSet: 10,
            modalities: ["Libre"],
          },
        ],
      },
    ],
    programs: [
      {
        id: "prg_1",
        name: "Libre — Saison",
        discipline: "Libre",
        description: "Focus on gathers",
        goalNotes: "Hit 2.5 average",
        weeklyMinutesTarget: 180,
        targetMatchAverage: 2.5,
        targetHighRun: 25,
        isActive: true,
        skills: [
          {
            skillId: "skl_1",
            skillName: "Rappel long",
            priority: 25,
            targetMasteryPct: 80,
            sortOrder: 0,
          },
        ],
      },
    ],
  });

  const parsed = parseAndValidateImport(serializeBundle(bundle), [], [], []);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.bundle?.programs.length, 1);
  assert.equal(parsed.bundle?.programs[0].name, "Libre — Saison");
  assert.equal(parsed.bundle?.programs[0].targetMatchAverage, 2.5);
  assert.equal(parsed.bundle?.programs[0].skills[0].priority, 25);
  assert.equal(parsed.preview?.newPrograms, 1);
});
