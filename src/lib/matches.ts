import type { MatchRecord } from "../types.ts";

export interface PastAdversary {
  name: string;
  lastLevel: string;
  matchCount: number;
  lastPlayedAt: number;
}

/**
 * Extracts unique past adversaries from match history, deduplicated
 * case-insensitively and ordered by most recently played.
 */
export function extractPastAdversaries(matches: MatchRecord[]): PastAdversary[] {
  const byKey = new Map<string, PastAdversary>();

  for (const m of matches) {
    const trimmed = m.adversaryName.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        name: trimmed,
        lastLevel: m.adversaryLevel || "Intermediate",
        matchCount: 1,
        lastPlayedAt: m.timestamp,
      });
    } else {
      existing.matchCount += 1;
      if (m.timestamp >= existing.lastPlayedAt) {
        existing.name = trimmed;
        existing.lastLevel = m.adversaryLevel || existing.lastLevel;
        existing.lastPlayedAt = m.timestamp;
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (b.lastPlayedAt !== a.lastPlayedAt) {
      return b.lastPlayedAt - a.lastPlayedAt;
    }
    return a.name.localeCompare(b.name);
  });
}

/**
 * Normalizes a typed adversary name against existing past adversaries
 * (case-insensitive) to avoid duplicate casing variants.
 */
export function resolveAdversaryName(
  rawName: string,
  pastAdversaries: PastAdversary[]
): string {
  const trimmed = rawName.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  const matched = pastAdversaries.find((a) => a.name.toLowerCase() === lower);
  return matched ? matched.name : trimmed;
}

/**
 * Sanitizes an unsigned integer string draft so users can freely backspace
 * down to an empty string without React snapping back a default value.
 */
export function sanitizeUnsignedIntInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 0) return "";
  return digits.replace(/^0+(?=\d)/, "");
}

/**
 * Sanitizes a non-negative decimal string draft (for numeric objectives like
 * target match average). Allows empty string and single decimal separator.
 */
export function sanitizeUnsignedDecimalInput(raw: string): string {
  const normalized = raw.replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const firstDot = normalized.indexOf(".");
  if (firstDot === -1) {
    return normalized.length > 1
      ? normalized.replace(/^0+(?=\d)/, "")
      : normalized;
  }
  const intPart = normalized.slice(0, firstDot).replace(/^0+(?=\d)/, "") || "0";
  const fracPart = normalized.slice(firstDot + 1).replace(/\./g, "").slice(0, 3);
  return `${intPart}.${fracPart}`;
}

export interface MatchNumericValidationResult {
  ok: boolean;
  error?: string;
  innings: number;
  points: number;
  highRun: number;
}

export function validateMatchNumericInputs(params: {
  inningsInput: string;
  pointsInput: string;
  highRunInput: string;
}): MatchNumericValidationResult {
  const inningsStr = params.inningsInput.trim();
  if (!inningsStr) {
    return {
      ok: false,
      error: "Please enter the number of innings (at least 1).",
      innings: 0,
      points: 0,
      highRun: 0,
    };
  }
  const innings = Number.parseInt(inningsStr, 10);
  if (!Number.isFinite(innings) || innings < 1) {
    return {
      ok: false,
      error: "Innings must be at least 1.",
      innings: 0,
      points: 0,
      highRun: 0,
    };
  }

  const points = params.pointsInput.trim()
    ? Number.parseInt(params.pointsInput.trim(), 10)
    : 0;
  const highRun = params.highRunInput.trim()
    ? Number.parseInt(params.highRunInput.trim(), 10)
    : 0;

  if (!Number.isFinite(points) || points < 0) {
    return {
      ok: false,
      error: "Points must be 0 or greater.",
      innings,
      points: 0,
      highRun: 0,
    };
  }
  if (!Number.isFinite(highRun) || highRun < 0) {
    return {
      ok: false,
      error: "High run must be 0 or greater.",
      innings,
      points,
      highRun: 0,
    };
  }

  return {
    ok: true,
    innings,
    points,
    highRun,
  };
}
