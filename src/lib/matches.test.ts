import test from "node:test";
import assert from "node:assert/strict";
import {
  extractPastAdversaries,
  resolveAdversaryName,
  sanitizeUnsignedDecimalInput,
  sanitizeUnsignedIntInput,
  validateMatchNumericInputs,
} from "./matches.ts";
import type { MatchRecord } from "../types.ts";

function makeMatch(
  id: string,
  adversaryName: string,
  adversaryLevel: string,
  timestamp: number
): MatchRecord {
  return {
    id,
    gameModality: "Libre",
    tableSize: "2.8m",
    adversaryName,
    adversaryLevel,
    setsPlayed: 20,
    pointsScored: 30,
    highRun: 6,
    outcome: "Win",
    matchType: "Friendly",
    notes: "",
    timestamp,
  };
}

test("extractPastAdversaries deduplicates case-insensitively and preserves latest level & order", () => {
  const matches = [
    makeMatch("m1", "jean dupont", "Intermediate", 1000),
    makeMatch("m2", "Marie Martin", "Advanced", 2000),
    makeMatch("m3", "Jean Dupont", "Pro", 3000),
    makeMatch("m4", "   ", "Beginner", 4000),
  ];

  const list = extractPastAdversaries(matches);
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], {
    name: "Jean Dupont",
    lastLevel: "Pro",
    matchCount: 2,
    lastPlayedAt: 3000,
  });
  assert.deepEqual(list[1], {
    name: "Marie Martin",
    lastLevel: "Advanced",
    matchCount: 1,
    lastPlayedAt: 2000,
  });
});

test("resolveAdversaryName reuses canonical casing when matching existing opponent", () => {
  const past = extractPastAdversaries([
    makeMatch("m1", "Jean Dupont", "Advanced", 1000),
  ]);
  assert.equal(resolveAdversaryName("  jean dupont ", past), "Jean Dupont");
  assert.equal(resolveAdversaryName("  Paul Durand ", past), "Paul Durand");
  assert.equal(resolveAdversaryName("   ", past), "");
});

test("sanitizeUnsignedIntInput allows full erasure and strips non-digits", () => {
  assert.equal(sanitizeUnsignedIntInput(""), "");
  assert.equal(sanitizeUnsignedIntInput("0"), "0");
  assert.equal(sanitizeUnsignedIntInput("007"), "7");
  assert.equal(sanitizeUnsignedIntInput("25abc"), "25");
  assert.equal(sanitizeUnsignedIntInput("-12"), "12");
});

test("sanitizeUnsignedDecimalInput allows empty and single decimal point", () => {
  assert.equal(sanitizeUnsignedDecimalInput(""), "");
  assert.equal(sanitizeUnsignedDecimalInput("2,5"), "2.5");
  assert.equal(sanitizeUnsignedDecimalInput("0.75"), "0.75");
  assert.equal(sanitizeUnsignedDecimalInput("1.2.3"), "1.23");
});

test("validateMatchNumericInputs rejects empty or zero innings and parses blank points/highRun as 0", () => {
  const emptyInnings = validateMatchNumericInputs({
    inningsInput: "",
    pointsInput: "10",
    highRunInput: "3",
  });
  assert.equal(emptyInnings.ok, false);

  const zeroInnings = validateMatchNumericInputs({
    inningsInput: "0",
    pointsInput: "10",
    highRunInput: "3",
  });
  assert.equal(zeroInnings.ok, false);

  const valid = validateMatchNumericInputs({
    inningsInput: "25",
    pointsInput: "",
    highRunInput: "",
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.innings, 25);
  assert.equal(valid.points, 0);
  assert.equal(valid.highRun, 0);
});
