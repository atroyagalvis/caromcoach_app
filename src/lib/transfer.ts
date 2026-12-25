import {
  ERROR_CAUSES,
  MATCH_OUTCOMES,
  MATCH_TYPES,
  type CaromExportBundle,
  type Difficulty,
  type ErrorCause,
  type EvaluationType,
  type ExportBundleKind,
  type ExportDrill,
  type ExportSkill,
  type MatchOutcome,
  type MatchRecord,
  type MatchType,
  type Skill,
  type TrainingSession,
} from "../types.ts";

const VALID_DIFFICULTIES = new Set<Difficulty>([
  "Beginner",
  "Intermediate",
  "Advanced",
]);

const VALID_EVAL_TYPES = new Set<EvaluationType>([
  "success_rate",
  "streak",
  "high_score",
]);

const VALID_ERROR_CAUSES = new Set<string>(ERROR_CAUSES);
const VALID_MATCH_OUTCOMES = new Set<string>(MATCH_OUTCOMES);
const VALID_MATCH_TYPES = new Set<string>(MATCH_TYPES);

function normalizeErrorCauses(raw: unknown): ErrorCause[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<ErrorCause>();
  const out: ErrorCause[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (VALID_ERROR_CAUSES.has(trimmed) && !seen.has(trimmed as ErrorCause)) {
        seen.add(trimmed as ErrorCause);
        out.push(trimmed as ErrorCause);
      }
    }
  }
  return out;
}

function normalizeMatchOutcome(raw: unknown): MatchOutcome | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return VALID_MATCH_OUTCOMES.has(trimmed) ? (trimmed as MatchOutcome) : null;
}

function normalizeMatchType(raw: unknown): MatchType {
  if (typeof raw !== "string") return "Friendly";
  const trimmed = raw.trim();
  return VALID_MATCH_TYPES.has(trimmed) ? (trimmed as MatchType) : "Friendly";
}

export interface NormalizedImportDrill {
  id?: string;
  name: string;
  description: string;
  difficulty: Difficulty;
  evaluationType: EvaluationType;
  targetValue: number;
  attemptsPerSet: number | null;
  modalities: string[];
  instructionUrl?: string | null;
  archivedAt: number | null;
  createdAt?: number;
}

export interface NormalizedImportSkill {
  id?: string;
  name: string;
  description: string;
  icon: string;
  priority: number;
  modalities: string[];
  archivedAt: number | null;
  createdAt?: number;
  drills: NormalizedImportDrill[];
}

export interface NormalizedImportBundle {
  kind: ExportBundleKind;
  skills: NormalizedImportSkill[];
  sessions: TrainingSession[];
  matches: MatchRecord[];
}

export interface ImportPreviewSummary {
  kind: ExportBundleKind;
  newSkills: number;
  updatedSkills: number;
  newDrills: number;
  updatedDrills: number;
  ignoredDrills: number;
  newSessions: number;
  skippedSessions: number;
  newMatches: number;
  skippedMatches: number;
  warnings: string[];
}

export interface ImportParseResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  bundle?: NormalizedImportBundle;
  preview?: ImportPreviewSummary;
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  return out;
}

function asOptionalId(raw: unknown): string | undefined {
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw.trim();
  }
  return undefined;
}

function asOptionalTimestamp(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  return null;
}

export function buildExportBundle(params: {
  kind: ExportBundleKind;
  skills: ExportSkill[];
  sessions?: TrainingSession[];
  matches?: MatchRecord[];
  exportedAt?: string;
}): CaromExportBundle {
  const bundle: CaromExportBundle = {
    schema: "caromcoach",
    version: 1,
    kind: params.kind,
    exportedAt: params.exportedAt ?? new Date().toISOString(),
    skills: params.skills,
  };
  if (params.kind === "full_backup") {
    bundle.sessions = params.sessions ?? [];
    bundle.matches = params.matches ?? [];
  }
  return bundle;
}

export function parseAndValidateImport(
  rawText: string,
  existingSkills: Skill[],
  existingSessions: TrainingSession[],
  existingMatches: MatchRecord[]
): ImportParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!rawText || !rawText.trim()) {
    return { ok: false, errors: ["JSON input is empty."], warnings: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      errors: [
        `Invalid JSON syntax: ${err instanceof Error ? err.message : "could not parse"}`,
      ],
      warnings: [],
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      errors: ["Root JSON value must be an object."],
      warnings: [],
    };
  }

  const root = parsed as Record<string, unknown>;

  if (root.schema !== undefined && root.schema !== "caromcoach") {
    errors.push(
      `Unsupported schema "${String(root.schema)}". Expected "caromcoach".`
    );
  }

  if (root.version !== undefined && root.version !== 1) {
    errors.push(
      `Unsupported version "${String(root.version)}". Expected version 1.`
    );
  }

  const rawKind = root.kind;
  let kind: ExportBundleKind = "syllabus";
  if (rawKind === "full_backup" || rawKind === "syllabus") {
    kind = rawKind;
  } else if (rawKind !== undefined) {
    errors.push(
      `Invalid bundle kind "${String(rawKind)}". Expected "syllabus" or "full_backup".`
    );
  } else if (Array.isArray(root.sessions) || Array.isArray(root.matches)) {
    kind = "full_backup";
  }

  if (!Array.isArray(root.skills)) {
    errors.push('Missing required "skills" array.');
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  const rawSkills = root.skills as unknown[];
  const normalizedSkills: NormalizedImportSkill[] = [];
  let ignoredDrills = 0;

  for (let sIdx = 0; sIdx < rawSkills.length; sIdx++) {
    const rawSkill = rawSkills[sIdx];
    if (!rawSkill || typeof rawSkill !== "object" || Array.isArray(rawSkill)) {
      errors.push(`skills[${sIdx}] must be an object.`);
      continue;
    }
    const sObj = rawSkill as Record<string, unknown>;
    const skillName =
      typeof sObj.name === "string" ? sObj.name.trim() : "";
    if (!skillName) {
      errors.push(`skills[${sIdx}] is missing a non-empty "name".`);
      continue;
    }

    const skillDescription =
      typeof sObj.description === "string" ? sObj.description.trim() : "";
    const skillIcon =
      typeof sObj.icon === "string" && sObj.icon.trim().length > 0
        ? sObj.icon.trim()
        : "🎯";
    const skillPriority =
      typeof sObj.priority === "number" && Number.isFinite(sObj.priority)
        ? Math.max(1, Math.round(sObj.priority))
        : 10;
    const skillModalities = normalizeStringArray(sObj.modalities);
    const skillArchivedAt = asOptionalTimestamp(sObj.archivedAt);
    const skillCreatedAt = asOptionalTimestamp(sObj.createdAt) ?? undefined;
    const skillId = asOptionalId(sObj.id);

    const rawDrills = Array.isArray(sObj.drills) ? sObj.drills : [];
    const normalizedDrills: NormalizedImportDrill[] = [];

    for (let dIdx = 0; dIdx < rawDrills.length; dIdx++) {
      const rawDrill = rawDrills[dIdx];
      if (!rawDrill || typeof rawDrill !== "object" || Array.isArray(rawDrill)) {
        errors.push(`skills[${sIdx}].drills[${dIdx}] must be an object.`);
        continue;
      }
      const dObj = rawDrill as Record<string, unknown>;
      const drillName =
        typeof dObj.name === "string" ? dObj.name.trim() : "";
      if (!drillName) {
        errors.push(
          `skills[${sIdx}].drills[${dIdx}] in "${skillName}" is missing a non-empty "name".`
        );
        continue;
      }

      // Mandatory modality tag check: warn & ignore if missing or empty
      const drillModalities = normalizeStringArray(dObj.modalities);
      if (drillModalities.length === 0) {
        ignoredDrills += 1;
        warnings.push(
          `Ignored drill "${drillName}" in "${skillName}": missing mandatory modality tag.`
        );
        continue;
      }

      const rawDiff =
        typeof dObj.difficulty === "string" ? dObj.difficulty : "Intermediate";
      if (!VALID_DIFFICULTIES.has(rawDiff as Difficulty)) {
        errors.push(
          `Drill "${drillName}" has invalid difficulty "${rawDiff}". Use Beginner, Intermediate, or Advanced.`
        );
        continue;
      }

      const rawEval =
        typeof dObj.evaluationType === "string"
          ? dObj.evaluationType
          : "success_rate";
      if (!VALID_EVAL_TYPES.has(rawEval as EvaluationType)) {
        errors.push(
          `Drill "${drillName}" has invalid evaluationType "${rawEval}". Use success_rate, streak, or high_score.`
        );
        continue;
      }

      const targetValue =
        typeof dObj.targetValue === "number" &&
        Number.isFinite(dObj.targetValue) &&
        dObj.targetValue > 0
          ? Math.round(dObj.targetValue)
          : 10;

      let attemptsPerSet: number | null = null;
      if (rawEval === "success_rate") {
        attemptsPerSet =
          typeof dObj.attemptsPerSet === "number" &&
          Number.isFinite(dObj.attemptsPerSet) &&
          dObj.attemptsPerSet > 0
            ? Math.round(dObj.attemptsPerSet)
            : Math.max(10, targetValue);
      }

      let instructionUrl: string | null | undefined = undefined;
      if ("instructionUrl" in dObj) {
        if (typeof dObj.instructionUrl === "string") {
          instructionUrl = dObj.instructionUrl.trim() || null;
        } else if (dObj.instructionUrl === null) {
          instructionUrl = null;
        }
      }

      normalizedDrills.push({
        id: asOptionalId(dObj.id),
        name: drillName,
        description:
          typeof dObj.description === "string" ? dObj.description.trim() : "",
        difficulty: rawDiff as Difficulty,
        evaluationType: rawEval as EvaluationType,
        targetValue,
        attemptsPerSet,
        modalities: drillModalities,
        instructionUrl,
        archivedAt: asOptionalTimestamp(dObj.archivedAt),
        createdAt: asOptionalTimestamp(dObj.createdAt) ?? undefined,
      });
    }

    normalizedSkills.push({
      id: skillId,
      name: skillName,
      description: skillDescription,
      icon: skillIcon,
      priority: skillPriority,
      modalities: skillModalities,
      archivedAt: skillArchivedAt,
      createdAt: skillCreatedAt,
      drills: normalizedDrills,
    });
  }

  // Parse optional sessions and matches (full_backup)
  const normalizedSessions: TrainingSession[] = [];
  if (root.sessions !== undefined) {
    if (!Array.isArray(root.sessions)) {
      errors.push('"sessions" must be an array when provided.');
    } else {
      for (let i = 0; i < root.sessions.length; i++) {
        const item = root.sessions[i];
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          errors.push(`sessions[${i}] must be an object.`);
          continue;
        }
        const o = item as Record<string, unknown>;
        const id = asOptionalId(o.id);
        const skillId = asOptionalId(o.skillId);
        const drillId = asOptionalId(o.drillId);
        if (!id || !skillId || !drillId) {
          warnings.push(`Skipped session[${i}]: missing id, skillId, or drillId.`);
          continue;
        }
        normalizedSessions.push({
          id,
          skillId,
          drillId,
          durationSeconds:
            typeof o.durationSeconds === "number" &&
            Number.isFinite(o.durationSeconds)
              ? Math.max(0, Math.round(o.durationSeconds))
              : 0,
          score:
            typeof o.score === "number" && Number.isFinite(o.score)
              ? Math.max(0, Math.round(o.score))
              : 0,
          attempts:
            typeof o.attempts === "number" && Number.isFinite(o.attempts)
              ? Math.max(0, Math.round(o.attempts))
              : null,
          errorCauses: normalizeErrorCauses(o.errorCauses),
          notes: typeof o.notes === "string" ? o.notes : "",
          timestamp:
            typeof o.timestamp === "number" && Number.isFinite(o.timestamp)
              ? Math.round(o.timestamp)
              : Date.now(),
        });
      }
    }
  }

  const normalizedMatches: MatchRecord[] = [];
  if (root.matches !== undefined) {
    if (!Array.isArray(root.matches)) {
      errors.push('"matches" must be an array when provided.');
    } else {
      for (let i = 0; i < root.matches.length; i++) {
        const item = root.matches[i];
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          errors.push(`matches[${i}] must be an object.`);
          continue;
        }
        const o = item as Record<string, unknown>;
        const id = asOptionalId(o.id);
        const adversaryName =
          typeof o.adversaryName === "string" ? o.adversaryName.trim() : "";
        if (!id || !adversaryName) {
          warnings.push(`Skipped match[${i}]: missing id or adversaryName.`);
          continue;
        }
        normalizedMatches.push({
          id,
          gameModality:
            typeof o.gameModality === "string" && o.gameModality.trim()
              ? o.gameModality.trim()
              : "Libre",
          tableSize:
            typeof o.tableSize === "string" && o.tableSize.trim()
              ? o.tableSize.trim()
              : "2.8m",
          adversaryName,
          adversaryLevel:
            typeof o.adversaryLevel === "string" && o.adversaryLevel.trim()
              ? o.adversaryLevel.trim()
              : "Intermediate",
          setsPlayed:
            typeof o.setsPlayed === "number" && Number.isFinite(o.setsPlayed)
              ? Math.max(1, Math.round(o.setsPlayed))
              : 1,
          pointsScored:
            typeof o.pointsScored === "number" &&
            Number.isFinite(o.pointsScored)
              ? Math.max(0, Math.round(o.pointsScored))
              : 0,
          highRun:
            typeof o.highRun === "number" && Number.isFinite(o.highRun)
              ? Math.max(0, Math.round(o.highRun))
              : 0,
          outcome: normalizeMatchOutcome(o.outcome),
          matchType: normalizeMatchType(o.matchType),
          notes: typeof o.notes === "string" ? o.notes : "",
          timestamp:
            typeof o.timestamp === "number" && Number.isFinite(o.timestamp)
              ? Math.round(o.timestamp)
              : Date.now(),
        });
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  // Compute merge preview counts against existing DB records
  const existingSkillById = new Map(existingSkills.map((s) => [s.id, s]));
  const existingSkillByName = new Map(
    existingSkills.map((s) => [s.name.trim().toLowerCase(), s])
  );
  const existingSessionIds = new Set(existingSessions.map((s) => s.id));
  const existingMatchIds = new Set(existingMatches.map((m) => m.id));

  let newSkills = 0;
  let updatedSkills = 0;
  let newDrills = 0;
  let updatedDrills = 0;

  for (const incomingSkill of normalizedSkills) {
    const matchedSkill =
      (incomingSkill.id ? existingSkillById.get(incomingSkill.id) : undefined) ??
      existingSkillByName.get(incomingSkill.name.toLowerCase());

    if (matchedSkill) {
      updatedSkills += 1;
    } else {
      newSkills += 1;
    }

    const existingDrillById = new Map(
      (matchedSkill?.drills ?? []).map((d) => [d.id, d])
    );
    const existingDrillByName = new Map(
      (matchedSkill?.drills ?? []).map((d) => [d.name.trim().toLowerCase(), d])
    );

    for (const incomingDrill of incomingSkill.drills) {
      const matchedDrill =
        (incomingDrill.id
          ? existingDrillById.get(incomingDrill.id)
          : undefined) ??
        existingDrillByName.get(incomingDrill.name.toLowerCase());
      if (matchedDrill) {
        updatedDrills += 1;
      } else {
        newDrills += 1;
      }
    }
  }

  let newSessions = 0;
  let skippedSessions = 0;
  for (const s of normalizedSessions) {
    if (existingSessionIds.has(s.id)) skippedSessions += 1;
    else newSessions += 1;
  }

  let newMatches = 0;
  let skippedMatches = 0;
  for (const m of normalizedMatches) {
    if (existingMatchIds.has(m.id)) skippedMatches += 1;
    else newMatches += 1;
  }

  const bundle: NormalizedImportBundle = {
    kind,
    skills: normalizedSkills,
    sessions: normalizedSessions,
    matches: normalizedMatches,
  };

  return {
    ok: true,
    errors: [],
    warnings,
    bundle,
    preview: {
      kind,
      newSkills,
      updatedSkills,
      newDrills,
      updatedDrills,
      ignoredDrills,
      newSessions,
      skippedSessions,
      newMatches,
      skippedMatches,
      warnings,
    },
  };
}

export function formatExportFilename(kind: ExportBundleKind): string {
  const date = new Date().toISOString().slice(0, 10);
  const prefix =
    kind === "full_backup" ? "caromcoach-backup" : "caromcoach-syllabus";
  return `${prefix}-${date}.json`;
}

export function serializeBundle(bundle: CaromExportBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export type { ExportDrill, ExportSkill };
