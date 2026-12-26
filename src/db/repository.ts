import Database from "@tauri-apps/plugin-sql";
import {
  ERROR_CAUSES,
  MATCH_OUTCOMES,
  MATCH_TYPES,
  type CaromExportBundle,
  type Difficulty,
  type DrillSummary,
  type ErrorCause,
  type EvaluationType,
  type ExportBundleKind,
  type ExportDrill,
  type ExportProgram,
  type ExportSkill,
  type MatchOutcome,
  type MatchRecord,
  type MatchType,
  type ProgramSkillAssignment,
  type Skill,
  type TrainingProgram,
  type TrainingSession,
} from "../types.ts";
import {
  buildExportBundle,
  type NormalizedImportBundle,
} from "../lib/transfer.ts";

const DB_URL = "sqlite:caromcoach.db";

interface SqlDbClient {
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
  execute(
    query: string,
    bindValues?: unknown[]
  ): Promise<{ rowsAffected?: number }>;
}

let dbInstance: SqlDbClient | null = null;
let dbPromise: Promise<SqlDbClient> | null = null;

const VALID_ERROR_CAUSES = new Set<string>(ERROR_CAUSES);
const VALID_MATCH_OUTCOMES = new Set<string>(MATCH_OUTCOMES);
const VALID_MATCH_TYPES = new Set<string>(MATCH_TYPES);

function normalizeErrorCauses(causes: string[] | undefined): ErrorCause[] {
  if (!Array.isArray(causes)) return [];
  const seen = new Set<ErrorCause>();
  const out: ErrorCause[] = [];
  for (const c of causes) {
    const trimmed = c.trim();
    if (VALID_ERROR_CAUSES.has(trimmed) && !seen.has(trimmed as ErrorCause)) {
      seen.add(trimmed as ErrorCause);
      out.push(trimmed as ErrorCause);
    }
  }
  return out;
}

function parseErrorCauses(raw: string | null | undefined): ErrorCause[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeErrorCauses(
      parsed.filter((item): item is string => typeof item === "string")
    );
  } catch {
    return [];
  }
}

function parseMatchOutcome(raw: string | null | undefined): MatchOutcome | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return VALID_MATCH_OUTCOMES.has(trimmed) ? (trimmed as MatchOutcome) : null;
}

function parseMatchType(raw: string | null | undefined): MatchType {
  if (!raw) return "Friendly";
  const trimmed = raw.trim();
  return VALID_MATCH_TYPES.has(trimmed) ? (trimmed as MatchType) : "Friendly";
}

function generateId(prefix: string): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeModalities(modalities: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of modalities) {
    const trimmed = m.trim();
    if (trimmed.length > 0 && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function parseModalities(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeModalities(
      parsed.filter((item): item is string => typeof item === "string")
    );
  } catch {
    return [];
  }
}

async function getDb(): Promise<SqlDbClient> {
  if (dbInstance) return dbInstance;
  if (!dbPromise) {
    dbPromise = (async () => {
      if (
        import.meta.env.DEV &&
        typeof window !== "undefined" &&
        !("__TAURI_INTERNALS__" in window)
      ) {
        const devClient: SqlDbClient = {
          async select<T>(query: string, bindValues: unknown[] = []): Promise<T> {
            const res = await fetch("/__dev_sqlite/select", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ query, bindValues }),
            });
            if (!res.ok) {
              throw new Error(await res.text());
            }
            return (await res.json()) as T;
          },
          async execute(query: string, bindValues: unknown[] = []) {
            const res = await fetch("/__dev_sqlite/execute", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ query, bindValues }),
            });
            if (!res.ok) {
              throw new Error(await res.text());
            }
            return (await res.json()) as { rowsAffected?: number };
          },
        };
        await devClient.execute("PRAGMA foreign_keys = ON;");
        dbInstance = devClient;
        return devClient;
      }

      const db = await Database.load(DB_URL);
      await db.execute("PRAGMA foreign_keys = ON;");
      try {
        await db.execute("PRAGMA journal_mode = WAL;");
      } catch {
        // Ignore if WAL is unsupported in a particular environment
      }
      dbInstance = db;
      return db;
    })();
  }
  return dbPromise;
}

export async function initDatabase(): Promise<void> {
  await getDb();
}

interface SkillRow {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  priority: number;
  modalities: string | null;
  archived_at: number | null;
  created_at: number;
}

interface DrillSummaryRow {
  id: string;
  skill_id: string;
  name: string;
  description: string | null;
  difficulty: Difficulty;
  evaluation_type: EvaluationType;
  target_value: number;
  attempts_per_set: number | null;
  modalities: string | null;
  has_instruction_image: number;
  archived_at: number | null;
  created_at: number;
}

interface DrillFullRow {
  id: string;
  skill_id: string;
  name: string;
  description: string | null;
  difficulty: Difficulty;
  evaluation_type: EvaluationType;
  target_value: number;
  attempts_per_set: number | null;
  modalities: string | null;
  instruction_url: string | null;
  archived_at: number | null;
  created_at: number;
}

interface SessionRow {
  id: string;
  skill_id: string;
  drill_id: string;
  session_group_id: string | null;
  duration_seconds: number;
  score: number;
  attempts: number | null;
  error_causes: string | null;
  notes: string | null;
  timestamp: number;
}

interface MatchRow {
  id: string;
  game_modality: string;
  table_size: string;
  adversary_name: string;
  adversary_level: string;
  sets_played: number;
  points_scored: number;
  high_run: number;
  outcome: string | null;
  match_type: string | null;
  notes: string | null;
  timestamp: number;
}

interface ProgramRow {
  id: string;
  name: string;
  discipline: string | null;
  description: string | null;
  goal_notes: string | null;
  weekly_minutes_target: number | null;
  target_match_average: number | null;
  target_high_run: number | null;
  is_active: number;
  archived_at: number | null;
  created_at: number;
}

interface ProgramSkillRow {
  program_id: string;
  skill_id: string;
  priority: number;
  target_mastery_pct: number | null;
  sort_order: number;
}

export async function getSkillsWithDrills(): Promise<Skill[]> {
  const db = await getDb();
  const [skillRows, drillRows] = await Promise.all([
    db.select<SkillRow[]>(
      `SELECT id, name, description, icon, priority, modalities, archived_at, created_at
       FROM skills
       ORDER BY priority DESC, name ASC`
    ),
    db.select<DrillSummaryRow[]>(
      `SELECT
         id,
         skill_id,
         name,
         description,
         difficulty,
         evaluation_type,
         target_value,
         attempts_per_set,
         modalities,
         CASE WHEN instruction_url IS NOT NULL AND instruction_url != '' THEN 1 ELSE 0 END AS has_instruction_image,
         archived_at,
         created_at
       FROM drills
       ORDER BY name ASC`
    ),
  ]);

  const drillsBySkill = new Map<string, DrillSummary[]>();
  for (const row of drillRows) {
    const drill: DrillSummary = {
      id: row.id,
      skillId: row.skill_id,
      name: row.name,
      description: row.description ?? "",
      difficulty: row.difficulty,
      evaluationType: row.evaluation_type,
      targetValue: row.target_value,
      attemptsPerSet: row.attempts_per_set,
      modalities: parseModalities(row.modalities),
      hasInstructionImage: row.has_instruction_image === 1,
      archivedAt: row.archived_at ?? null,
      createdAt: row.created_at,
    };
    const list = drillsBySkill.get(drill.skillId);
    if (list) {
      list.push(drill);
    } else {
      drillsBySkill.set(drill.skillId, [drill]);
    }
  }

  return skillRows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    icon: row.icon || "🎯",
    priority: row.priority,
    modalities: parseModalities(row.modalities),
    archivedAt: row.archived_at ?? null,
    createdAt: row.created_at,
    drills: drillsBySkill.get(row.id) ?? [],
  }));
}

export interface AddSkillInput {
  name: string;
  description?: string;
  icon?: string;
  priority?: number;
  modalities?: string[];
}

export async function addSkill(input: AddSkillInput): Promise<Skill> {
  const db = await getDb();
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Skill name is required.");
  }
  const skill: Skill = {
    id: generateId("skl"),
    name: trimmedName,
    description: (input.description ?? "").trim(),
    icon: (input.icon ?? "🎯").trim() || "🎯",
    priority: Math.max(1, Math.round(input.priority ?? 10)),
    modalities: normalizeModalities(input.modalities ?? []),
    archivedAt: null,
    createdAt: Date.now(),
    drills: [],
  };

  await db.execute(
    `INSERT INTO skills (id, name, description, icon, priority, modalities, archived_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      skill.id,
      skill.name,
      skill.description,
      skill.icon,
      skill.priority,
      JSON.stringify(skill.modalities),
      null,
      skill.createdAt,
    ]
  );

  return skill;
}

export interface UpdateSkillInput {
  id: string;
  name: string;
  description: string;
  icon: string;
  priority: number;
  modalities: string[];
}

export async function updateSkill(input: UpdateSkillInput): Promise<void> {
  const db = await getDb();
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Skill name is required.");
  }
  await db.execute(
    `UPDATE skills
     SET name = $1,
         description = $2,
         icon = $3,
         priority = $4,
         modalities = $5
     WHERE id = $6`,
    [
      trimmedName,
      input.description.trim(),
      input.icon.trim() || "🎯",
      Math.max(1, Math.round(input.priority)),
      JSON.stringify(normalizeModalities(input.modalities)),
      input.id,
    ]
  );
}

export async function updateSkillPriorities(
  updates: Array<{ id: string; priority: number }>
): Promise<void> {
  const db = await getDb();
  for (const item of updates) {
    await db.execute("UPDATE skills SET priority = $1 WHERE id = $2", [
      Math.max(1, Math.round(item.priority)),
      item.id,
    ]);
  }
}

export async function setSkillArchived(
  id: string,
  archived: boolean
): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE skills SET archived_at = $1 WHERE id = $2", [
    archived ? Date.now() : null,
    id,
  ]);
}

export async function deleteSkill(id: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM skills WHERE id = $1", [id]);
}

export async function getDrillInstructionImage(
  drillId: string
): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select<{ instruction_url: string | null }[]>(
    "SELECT instruction_url FROM drills WHERE id = $1 LIMIT 1",
    [drillId]
  );
  const url = rows[0]?.instruction_url;
  return url && url.trim().length > 0 ? url : null;
}

export interface AddDrillInput {
  skillId: string;
  name: string;
  description?: string;
  difficulty: Difficulty;
  evaluationType: EvaluationType;
  targetValue: number;
  attemptsPerSet: number | null;
  modalities: string[];
  instructionUrl?: string | null;
}

export async function addDrill(input: AddDrillInput): Promise<DrillSummary> {
  const db = await getDb();
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Drill name is required.");
  }
  const modalities = normalizeModalities(input.modalities);
  if (modalities.length === 0) {
    throw new Error("At least one modality tag is required for a drill.");
  }

  const attemptsPerSet =
    input.evaluationType === "success_rate"
      ? Math.max(1, Math.round(input.attemptsPerSet ?? 10))
      : null;
  const targetValue = Math.max(1, Math.round(input.targetValue));
  const instructionUrl =
    input.instructionUrl && input.instructionUrl.trim().length > 0
      ? input.instructionUrl.trim()
      : null;

  const drill: DrillSummary = {
    id: generateId("drl"),
    skillId: input.skillId,
    name: trimmedName,
    description: (input.description ?? "").trim(),
    difficulty: input.difficulty,
    evaluationType: input.evaluationType,
    targetValue,
    attemptsPerSet,
    modalities,
    hasInstructionImage: instructionUrl !== null,
    archivedAt: null,
    createdAt: Date.now(),
  };

  await db.execute(
    `INSERT INTO drills (
       id, skill_id, name, description, difficulty, evaluation_type,
       target_value, attempts_per_set, modalities, instruction_url,
       archived_at, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      drill.id,
      drill.skillId,
      drill.name,
      drill.description,
      drill.difficulty,
      drill.evaluationType,
      drill.targetValue,
      drill.attemptsPerSet,
      JSON.stringify(drill.modalities),
      instructionUrl,
      null,
      drill.createdAt,
    ]
  );

  return drill;
}

export interface UpdateDrillInput {
  id: string;
  skillId?: string;
  name: string;
  description: string;
  difficulty: Difficulty;
  evaluationType: EvaluationType;
  targetValue: number;
  attemptsPerSet: number | null;
  modalities: string[];
  instructionUrl?: string | null;
}

export async function updateDrill(input: UpdateDrillInput): Promise<void> {
  const db = await getDb();
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Drill name is required.");
  }
  const modalities = normalizeModalities(input.modalities);
  if (modalities.length === 0) {
    throw new Error("At least one modality tag is required for a drill.");
  }

  const attemptsPerSet =
    input.evaluationType === "success_rate"
      ? Math.max(1, Math.round(input.attemptsPerSet ?? 10))
      : null;
  const targetValue = Math.max(1, Math.round(input.targetValue));

  if (input.instructionUrl !== undefined) {
    if (input.skillId) {
      await db.execute(
        `UPDATE drills
         SET skill_id = $1,
             name = $2,
             description = $3,
             difficulty = $4,
             evaluation_type = $5,
             target_value = $6,
             attempts_per_set = $7,
             modalities = $8,
             instruction_url = $9
         WHERE id = $10`,
        [
          input.skillId,
          trimmedName,
          input.description.trim(),
          input.difficulty,
          input.evaluationType,
          targetValue,
          attemptsPerSet,
          JSON.stringify(modalities),
          input.instructionUrl,
          input.id,
        ]
      );
      await db.execute(
        "UPDATE training_sessions SET skill_id = $1 WHERE drill_id = $2",
        [input.skillId, input.id]
      );
    } else {
      await db.execute(
        `UPDATE drills
         SET name = $1,
             description = $2,
             difficulty = $3,
             evaluation_type = $4,
             target_value = $5,
             attempts_per_set = $6,
             modalities = $7,
             instruction_url = $8
         WHERE id = $9`,
        [
          trimmedName,
          input.description.trim(),
          input.difficulty,
          input.evaluationType,
          targetValue,
          attemptsPerSet,
          JSON.stringify(modalities),
          input.instructionUrl,
          input.id,
        ]
      );
    }
  } else if (input.skillId) {
    await db.execute(
      `UPDATE drills
       SET skill_id = $1,
           name = $2,
           description = $3,
           difficulty = $4,
           evaluation_type = $5,
           target_value = $6,
           attempts_per_set = $7,
           modalities = $8
       WHERE id = $9`,
      [
        input.skillId,
        trimmedName,
        input.description.trim(),
        input.difficulty,
        input.evaluationType,
        targetValue,
        attemptsPerSet,
        JSON.stringify(modalities),
        input.id,
      ]
    );
    await db.execute(
      "UPDATE training_sessions SET skill_id = $1 WHERE drill_id = $2",
      [input.skillId, input.id]
    );
  } else {
    await db.execute(
      `UPDATE drills
       SET name = $1,
           description = $2,
           difficulty = $3,
           evaluation_type = $4,
           target_value = $5,
           attempts_per_set = $6,
           modalities = $7
       WHERE id = $8`,
      [
        trimmedName,
        input.description.trim(),
        input.difficulty,
        input.evaluationType,
        targetValue,
        attemptsPerSet,
        JSON.stringify(modalities),
        input.id,
      ]
    );
  }
}

export async function setDrillArchived(
  id: string,
  archived: boolean
): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE drills SET archived_at = $1 WHERE id = $2", [
    archived ? Date.now() : null,
    id,
  ]);
}

export async function deleteDrill(id: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM drills WHERE id = $1", [id]);
}

export async function getTrainingSessions(): Promise<TrainingSession[]> {
  const db = await getDb();
  const rows = await db.select<SessionRow[]>(
    `SELECT id, skill_id, drill_id, session_group_id, duration_seconds, score, attempts, error_causes, notes, timestamp
     FROM training_sessions
     ORDER BY timestamp DESC`
  );
  return rows.map((row) => ({
    id: row.id,
    skillId: row.skill_id,
    drillId: row.drill_id,
    sessionGroupId: row.session_group_id ?? null,
    durationSeconds: row.duration_seconds,
    score: row.score,
    attempts: row.attempts,
    errorCauses: parseErrorCauses(row.error_causes),
    notes: row.notes ?? "",
    timestamp: row.timestamp,
  }));
}

export interface AddTrainingSessionInput {
  skillId: string;
  drillId: string;
  sessionGroupId?: string | null;
  durationSeconds: number;
  score: number;
  attempts: number | null;
  errorCauses?: ErrorCause[];
  notes: string;
  timestamp?: number;
}

export async function addTrainingSession(
  input: AddTrainingSessionInput
): Promise<TrainingSession> {
  const db = await getDb();
  const session: TrainingSession = {
    id: generateId("ses"),
    skillId: input.skillId,
    drillId: input.drillId,
    sessionGroupId: input.sessionGroupId?.trim() || null,
    durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
    score: Math.max(0, Math.round(input.score)),
    attempts:
      input.attempts !== null ? Math.max(0, Math.round(input.attempts)) : null,
    errorCauses: normalizeErrorCauses(input.errorCauses),
    notes: input.notes.trim(),
    timestamp: input.timestamp ?? Date.now(),
  };

  await db.execute(
    `INSERT INTO training_sessions (
       id, skill_id, drill_id, session_group_id, duration_seconds, score, attempts, error_causes, notes, timestamp
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      session.id,
      session.skillId,
      session.drillId,
      session.sessionGroupId ?? null,
      session.durationSeconds,
      session.score,
      session.attempts,
      JSON.stringify(session.errorCauses),
      session.notes,
      session.timestamp,
    ]
  );

  return session;
}

export async function deleteTrainingSession(id: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM training_sessions WHERE id = $1", [id]);
}

export async function getMatches(limit?: number): Promise<MatchRecord[]> {
  const db = await getDb();
  const sql =
    limit !== undefined
      ? `SELECT id, game_modality, table_size, adversary_name, adversary_level,
                sets_played, points_scored, high_run, outcome, match_type, notes, timestamp
         FROM matches
         ORDER BY timestamp DESC
         LIMIT $1`
      : `SELECT id, game_modality, table_size, adversary_name, adversary_level,
                sets_played, points_scored, high_run, outcome, match_type, notes, timestamp
         FROM matches
         ORDER BY timestamp DESC`;

  const rows =
    limit !== undefined
      ? await db.select<MatchRow[]>(sql, [limit])
      : await db.select<MatchRow[]>(sql);

  return rows.map((row) => ({
    id: row.id,
    gameModality: row.game_modality,
    tableSize: row.table_size,
    adversaryName: row.adversary_name,
    adversaryLevel: row.adversary_level,
    setsPlayed: row.sets_played,
    pointsScored: row.points_scored,
    highRun: row.high_run,
    outcome: parseMatchOutcome(row.outcome),
    matchType: parseMatchType(row.match_type),
    notes: row.notes ?? "",
    timestamp: row.timestamp,
  }));
}

export interface AddMatchInput {
  gameModality: string;
  tableSize: string;
  adversaryName: string;
  adversaryLevel: string;
  setsPlayed: number;
  pointsScored: number;
  highRun: number;
  outcome?: MatchOutcome | null;
  matchType?: MatchType;
  notes?: string;
  timestamp?: number;
}

export async function addMatch(input: AddMatchInput): Promise<MatchRecord> {
  const db = await getDb();
  const match: MatchRecord = {
    id: generateId("mat"),
    gameModality: input.gameModality,
    tableSize: input.tableSize,
    adversaryName: input.adversaryName.trim(),
    adversaryLevel: input.adversaryLevel,
    setsPlayed: Math.max(1, Math.round(input.setsPlayed)),
    pointsScored: Math.max(0, Math.round(input.pointsScored)),
    highRun: Math.max(0, Math.round(input.highRun)),
    outcome: parseMatchOutcome(input.outcome ?? null),
    matchType: parseMatchType(input.matchType ?? "Friendly"),
    notes: (input.notes ?? "").trim(),
    timestamp: input.timestamp ?? Date.now(),
  };

  await db.execute(
    `INSERT INTO matches (
       id, game_modality, table_size, adversary_name, adversary_level,
       sets_played, points_scored, high_run, outcome, match_type, notes, timestamp
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      match.id,
      match.gameModality,
      match.tableSize,
      match.adversaryName,
      match.adversaryLevel,
      match.setsPlayed,
      match.pointsScored,
      match.highRun,
      match.outcome,
      match.matchType,
      match.notes,
      match.timestamp,
    ]
  );

  return match;
}

export async function deleteMatch(id: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM matches WHERE id = $1", [id]);
}

// ---------------------------------------------------------------------------
// Training Programs CRUD
// ---------------------------------------------------------------------------

export async function getTrainingPrograms(): Promise<TrainingProgram[]> {
  const db = await getDb();
  const [programRows, assignmentRows] = await Promise.all([
    db.select<ProgramRow[]>(
      `SELECT id, name, discipline, description, goal_notes,
              weekly_minutes_target, target_match_average, target_high_run,
              is_active, archived_at, created_at
       FROM training_programs
       ORDER BY is_active DESC, created_at DESC, name ASC`
    ),
    db.select<ProgramSkillRow[]>(
      `SELECT program_id, skill_id, priority, target_mastery_pct, sort_order
       FROM program_skills
       ORDER BY priority DESC, sort_order ASC`
    ),
  ]);

  const byProgram = new Map<string, ProgramSkillAssignment[]>();
  for (const row of assignmentRows) {
    const item: ProgramSkillAssignment = {
      skillId: row.skill_id,
      priority: Math.max(1, row.priority),
      targetMasteryPct: row.target_mastery_pct ?? null,
      sortOrder: row.sort_order ?? 0,
    };
    const list = byProgram.get(row.program_id);
    if (list) list.push(item);
    else byProgram.set(row.program_id, [item]);
  }

  return programRows.map((row) => ({
    id: row.id,
    name: row.name,
    discipline: row.discipline && row.discipline.trim() ? row.discipline.trim() : null,
    description: row.description ?? "",
    goalNotes: row.goal_notes ?? "",
    weeklyMinutesTarget: row.weekly_minutes_target ?? null,
    targetMatchAverage: row.target_match_average ?? null,
    targetHighRun: row.target_high_run ?? null,
    isActive: row.is_active === 1,
    archivedAt: row.archived_at ?? null,
    createdAt: row.created_at,
    skills: byProgram.get(row.id) ?? [],
  }));
}

export interface UpsertTrainingProgramInput {
  id?: string;
  name: string;
  discipline: string | null;
  description?: string;
  goalNotes?: string;
  weeklyMinutesTarget?: number | null;
  targetMatchAverage?: number | null;
  targetHighRun?: number | null;
  isActive?: boolean;
  skills: ProgramSkillAssignment[];
}

function normalizeProgramAssignments(
  skills: ProgramSkillAssignment[]
): ProgramSkillAssignment[] {
  const seen = new Set<string>();
  const out: ProgramSkillAssignment[] = [];
  for (let i = 0; i < skills.length; i++) {
    const s = skills[i];
    if (!s.skillId || seen.has(s.skillId)) continue;
    seen.add(s.skillId);
    out.push({
      skillId: s.skillId,
      priority: Math.max(1, Math.min(100, Math.round(s.priority || 10))),
      targetMasteryPct:
        s.targetMasteryPct !== null &&
        s.targetMasteryPct !== undefined &&
        Number.isFinite(s.targetMasteryPct)
          ? Math.max(10, Math.min(100, Math.round(s.targetMasteryPct)))
          : null,
      sortOrder: Number.isFinite(s.sortOrder) ? Math.round(s.sortOrder) : i,
    });
  }
  return out;
}

export async function addTrainingProgram(
  input: UpsertTrainingProgramInput
): Promise<TrainingProgram> {
  const db = await getDb();
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Program name is required.");
  }

  const normalizedSkills = normalizeProgramAssignments(input.skills);
  const program: TrainingProgram = {
    id: generateId("prg"),
    name: trimmedName,
    discipline: input.discipline?.trim() || null,
    description: (input.description ?? "").trim(),
    goalNotes: (input.goalNotes ?? "").trim(),
    weeklyMinutesTarget:
      input.weeklyMinutesTarget && input.weeklyMinutesTarget > 0
        ? Math.round(input.weeklyMinutesTarget)
        : null,
    targetMatchAverage:
      input.targetMatchAverage && input.targetMatchAverage > 0
        ? Number(input.targetMatchAverage.toFixed(2))
        : null,
    targetHighRun:
      input.targetHighRun && input.targetHighRun > 0
        ? Math.round(input.targetHighRun)
        : null,
    isActive: Boolean(input.isActive),
    archivedAt: null,
    createdAt: Date.now(),
    skills: normalizedSkills,
  };

  if (program.isActive) {
    await db.execute("UPDATE training_programs SET is_active = 0");
  }

  await db.execute(
    `INSERT INTO training_programs (
       id, name, discipline, description, goal_notes,
       weekly_minutes_target, target_match_average, target_high_run,
       is_active, archived_at, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      program.id,
      program.name,
      program.discipline,
      program.description,
      program.goalNotes,
      program.weeklyMinutesTarget,
      program.targetMatchAverage,
      program.targetHighRun,
      program.isActive ? 1 : 0,
      null,
      program.createdAt,
    ]
  );

  for (const s of program.skills) {
    await db.execute(
      `INSERT INTO program_skills (
         program_id, skill_id, priority, target_mastery_pct, sort_order
       ) VALUES ($1, $2, $3, $4, $5)`,
      [program.id, s.skillId, s.priority, s.targetMasteryPct, s.sortOrder]
    );
  }

  return program;
}

export async function updateTrainingProgram(
  input: UpsertTrainingProgramInput & { id: string }
): Promise<void> {
  const db = await getDb();
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Program name is required.");
  }

  const normalizedSkills = normalizeProgramAssignments(input.skills);

  await db.execute(
    `UPDATE training_programs
     SET name = $1,
         discipline = $2,
         description = $3,
         goal_notes = $4,
         weekly_minutes_target = $5,
         target_match_average = $6,
         target_high_run = $7
     WHERE id = $8`,
    [
      trimmedName,
      input.discipline?.trim() || null,
      (input.description ?? "").trim(),
      (input.goalNotes ?? "").trim(),
      input.weeklyMinutesTarget && input.weeklyMinutesTarget > 0
        ? Math.round(input.weeklyMinutesTarget)
        : null,
      input.targetMatchAverage && input.targetMatchAverage > 0
        ? Number(input.targetMatchAverage.toFixed(2))
        : null,
      input.targetHighRun && input.targetHighRun > 0
        ? Math.round(input.targetHighRun)
        : null,
      input.id,
    ]
  );

  await db.execute("DELETE FROM program_skills WHERE program_id = $1", [
    input.id,
  ]);
  for (const s of normalizedSkills) {
    await db.execute(
      `INSERT INTO program_skills (
         program_id, skill_id, priority, target_mastery_pct, sort_order
       ) VALUES ($1, $2, $3, $4, $5)`,
      [input.id, s.skillId, s.priority, s.targetMasteryPct, s.sortOrder]
    );
  }
}

export async function setActiveTrainingProgram(
  programId: string | null
): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE training_programs SET is_active = 0");
  if (programId) {
    await db.execute(
      "UPDATE training_programs SET is_active = 1 WHERE id = $1 AND archived_at IS NULL",
      [programId]
    );
  }
}

export async function setTrainingProgramArchived(
  id: string,
  archived: boolean
): Promise<void> {
  const db = await getDb();
  if (archived) {
    await db.execute(
      "UPDATE training_programs SET archived_at = $1, is_active = 0 WHERE id = $2",
      [Date.now(), id]
    );
  } else {
    await db.execute(
      "UPDATE training_programs SET archived_at = NULL WHERE id = $1",
      [id]
    );
  }
}

export async function deleteTrainingProgram(id: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM training_programs WHERE id = $1", [id]);
}

export async function exportBundleData(options: {
  kind: ExportBundleKind;
  includeImages: boolean;
}): Promise<CaromExportBundle> {
  const db = await getDb();

  const skillRows = await db.select<SkillRow[]>(
    `SELECT id, name, description, icon, priority, modalities, archived_at, created_at
     FROM skills
     ORDER BY priority DESC, name ASC`
  );

  const drillRows = options.includeImages
    ? await db.select<DrillFullRow[]>(
        `SELECT id, skill_id, name, description, difficulty, evaluation_type,
                target_value, attempts_per_set, modalities, instruction_url,
                archived_at, created_at
         FROM drills
         ORDER BY name ASC`
      )
    : await db.select<DrillFullRow[]>(
        `SELECT id, skill_id, name, description, difficulty, evaluation_type,
                target_value, attempts_per_set, modalities, NULL AS instruction_url,
                archived_at, created_at
         FROM drills
         ORDER BY name ASC`
      );

  const drillsBySkill = new Map<string, ExportDrill[]>();
  for (const row of drillRows) {
    const drill: ExportDrill = {
      id: row.id,
      name: row.name,
      description: row.description ?? "",
      difficulty: row.difficulty,
      evaluationType: row.evaluation_type,
      targetValue: row.target_value,
      attemptsPerSet: row.attempts_per_set,
      modalities: parseModalities(row.modalities),
      archivedAt: row.archived_at ?? null,
      createdAt: row.created_at,
    };
    if (options.includeImages) {
      drill.instructionUrl = row.instruction_url ?? null;
    }
    const list = drillsBySkill.get(row.skill_id);
    if (list) list.push(drill);
    else drillsBySkill.set(row.skill_id, [drill]);
  }

  const skills: ExportSkill[] = skillRows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    icon: row.icon || "🎯",
    priority: row.priority,
    modalities: parseModalities(row.modalities),
    archivedAt: row.archived_at ?? null,
    createdAt: row.created_at,
    drills: drillsBySkill.get(row.id) ?? [],
  }));

  const skillNameById = new Map(skillRows.map((s) => [s.id, s.name]));
  const rawPrograms = await getTrainingPrograms();
  const programs: ExportProgram[] = rawPrograms.map((p) => ({
    id: p.id,
    name: p.name,
    discipline: p.discipline,
    description: p.description,
    goalNotes: p.goalNotes,
    weeklyMinutesTarget: p.weeklyMinutesTarget,
    targetMatchAverage: p.targetMatchAverage,
    targetHighRun: p.targetHighRun,
    isActive: p.isActive,
    archivedAt: p.archivedAt,
    createdAt: p.createdAt,
    skills: p.skills.map((ps) => ({
      skillId: ps.skillId,
      skillName: skillNameById.get(ps.skillId),
      priority: ps.priority,
      targetMasteryPct: ps.targetMasteryPct,
      sortOrder: ps.sortOrder,
    })),
  }));

  if (options.kind === "full_backup") {
    const [sessions, matches] = await Promise.all([
      getTrainingSessions(),
      getMatches(),
    ]);
    return buildExportBundle({
      kind: "full_backup",
      skills,
      programs,
      sessions,
      matches,
    });
  }

  return buildExportBundle({
    kind: "syllabus",
    skills,
    programs,
  });
}

export interface ImportExecutionResult {
  skillsUpserted: number;
  drillsUpserted: number;
  programsUpserted: number;
  sessionsInserted: number;
  matchesInserted: number;
}

export async function importNormalizedBundle(
  bundle: NormalizedImportBundle,
  mode: "merge" | "replace"
): Promise<ImportExecutionResult> {
  const db = await getDb();
  const now = Date.now();

  if (mode === "replace") {
    await db.execute("DELETE FROM program_skills");
    await db.execute("DELETE FROM training_programs");
    await db.execute("DELETE FROM training_sessions");
    await db.execute("DELETE FROM drills");
    await db.execute("DELETE FROM skills");
    if (bundle.kind === "full_backup") {
      await db.execute("DELETE FROM matches");
    }
  }

  const existingSkills = mode === "merge" ? await getSkillsWithDrills() : [];
  const existingSkillById = new Map(existingSkills.map((s) => [s.id, s]));
  const existingSkillByName = new Map(
    existingSkills.map((s) => [s.name.trim().toLowerCase(), s])
  );

  const skillIdMap = new Map<string, string>();
  const drillIdMap = new Map<string, string>();
  const validDrillToSkill = new Map<string, string>();

  // Seed validDrillToSkill with existing drills for merge mode
  for (const s of existingSkills) {
    for (const d of s.drills) {
      validDrillToSkill.set(d.id, s.id);
    }
  }

  let skillsUpserted = 0;
  let drillsUpserted = 0;

  for (const incomingSkill of bundle.skills) {
    const matchedSkill =
      mode === "merge"
        ? (incomingSkill.id
            ? existingSkillById.get(incomingSkill.id)
            : undefined) ??
          existingSkillByName.get(incomingSkill.name.toLowerCase())
        : undefined;

    const targetSkillId =
      matchedSkill?.id ?? incomingSkill.id ?? generateId("skl");

    if (incomingSkill.id) {
      skillIdMap.set(incomingSkill.id, targetSkillId);
    }

    if (matchedSkill) {
      await db.execute(
        `UPDATE skills
         SET name = $1,
             description = $2,
             icon = $3,
             priority = $4,
             modalities = $5,
             archived_at = $6
         WHERE id = $7`,
        [
          incomingSkill.name,
          incomingSkill.description,
          incomingSkill.icon,
          incomingSkill.priority,
          JSON.stringify(incomingSkill.modalities),
          incomingSkill.archivedAt,
          targetSkillId,
        ]
      );
    } else {
      await db.execute(
        `INSERT INTO skills (
           id, name, description, icon, priority, modalities, archived_at, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          targetSkillId,
          incomingSkill.name,
          incomingSkill.description,
          incomingSkill.icon,
          incomingSkill.priority,
          JSON.stringify(incomingSkill.modalities),
          incomingSkill.archivedAt,
          incomingSkill.createdAt ?? now,
        ]
      );
    }
    skillsUpserted += 1;

    const existingDrillById = new Map(
      (matchedSkill?.drills ?? []).map((d) => [d.id, d])
    );
    const existingDrillByName = new Map(
      (matchedSkill?.drills ?? []).map((d) => [d.name.trim().toLowerCase(), d])
    );

    for (const incomingDrill of incomingSkill.drills) {
      // Defensive check: ignore drills missing mandatory modalities
      if (incomingDrill.modalities.length === 0) continue;

      const matchedDrill =
        mode === "merge"
          ? (incomingDrill.id
              ? existingDrillById.get(incomingDrill.id)
              : undefined) ??
            existingDrillByName.get(incomingDrill.name.toLowerCase())
          : undefined;

      const targetDrillId =
        matchedDrill?.id ?? incomingDrill.id ?? generateId("drl");

      if (incomingDrill.id) {
        drillIdMap.set(incomingDrill.id, targetDrillId);
      }
      validDrillToSkill.set(targetDrillId, targetSkillId);

      if (matchedDrill) {
        if (incomingDrill.instructionUrl !== undefined) {
          await db.execute(
            `UPDATE drills
             SET skill_id = $1,
                 name = $2,
                 description = $3,
                 difficulty = $4,
                 evaluation_type = $5,
                 target_value = $6,
                 attempts_per_set = $7,
                 modalities = $8,
                 instruction_url = $9,
                 archived_at = $10
             WHERE id = $11`,
            [
              targetSkillId,
              incomingDrill.name,
              incomingDrill.description,
              incomingDrill.difficulty,
              incomingDrill.evaluationType,
              incomingDrill.targetValue,
              incomingDrill.attemptsPerSet,
              JSON.stringify(incomingDrill.modalities),
              incomingDrill.instructionUrl,
              incomingDrill.archivedAt,
              targetDrillId,
            ]
          );
        } else {
          // Preserve existing diagram image when importing text-only syllabus
          await db.execute(
            `UPDATE drills
             SET skill_id = $1,
                 name = $2,
                 description = $3,
                 difficulty = $4,
                 evaluation_type = $5,
                 target_value = $6,
                 attempts_per_set = $7,
                 modalities = $8,
                 archived_at = $9
             WHERE id = $10`,
            [
              targetSkillId,
              incomingDrill.name,
              incomingDrill.description,
              incomingDrill.difficulty,
              incomingDrill.evaluationType,
              incomingDrill.targetValue,
              incomingDrill.attemptsPerSet,
              JSON.stringify(incomingDrill.modalities),
              incomingDrill.archivedAt,
              targetDrillId,
            ]
          );
        }
      } else {
        await db.execute(
          `INSERT INTO drills (
             id, skill_id, name, description, difficulty, evaluation_type,
             target_value, attempts_per_set, modalities, instruction_url,
             archived_at, created_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            targetDrillId,
            targetSkillId,
            incomingDrill.name,
            incomingDrill.description,
            incomingDrill.difficulty,
            incomingDrill.evaluationType,
            incomingDrill.targetValue,
            incomingDrill.attemptsPerSet,
            JSON.stringify(incomingDrill.modalities),
            incomingDrill.instructionUrl ?? null,
            incomingDrill.archivedAt,
            incomingDrill.createdAt ?? now,
          ]
        );
      }
      drillsUpserted += 1;
    }
  }

  // Upsert optional Training Programs
  let programsUpserted = 0;
  if (bundle.programs && bundle.programs.length > 0) {
    const [currentSkillsAfterUpsert, existingPrograms] = await Promise.all([
      getSkillsWithDrills(),
      mode === "merge" ? getTrainingPrograms() : Promise.resolve([]),
    ]);
    const validSkillIds = new Set(currentSkillsAfterUpsert.map((s) => s.id));
    const skillIdByLowerName = new Map(
      currentSkillsAfterUpsert.map((s) => [s.name.trim().toLowerCase(), s.id])
    );
    const existingProgById = new Map(existingPrograms.map((p) => [p.id, p]));
    const existingProgByName = new Map(
      existingPrograms.map((p) => [p.name.trim().toLowerCase(), p])
    );

    const hasIncomingActive = bundle.programs.some(
      (p) => p.isActive && p.archivedAt === null
    );
    if (hasIncomingActive) {
      await db.execute("UPDATE training_programs SET is_active = 0");
    }

    for (const incomingProg of bundle.programs) {
      const matchedProg =
        mode === "merge"
          ? (incomingProg.id
              ? existingProgById.get(incomingProg.id)
              : undefined) ??
            existingProgByName.get(incomingProg.name.toLowerCase())
          : undefined;
      const targetProgId =
        matchedProg?.id ?? incomingProg.id ?? generateId("prg");
      const isActiveInt =
        incomingProg.isActive && incomingProg.archivedAt === null ? 1 : 0;

      if (matchedProg) {
        await db.execute(
          `UPDATE training_programs
           SET name = $1,
               discipline = $2,
               description = $3,
               goal_notes = $4,
               weekly_minutes_target = $5,
               target_match_average = $6,
               target_high_run = $7,
               is_active = $8,
               archived_at = $9
           WHERE id = $10`,
          [
            incomingProg.name,
            incomingProg.discipline,
            incomingProg.description,
            incomingProg.goalNotes,
            incomingProg.weeklyMinutesTarget,
            incomingProg.targetMatchAverage,
            incomingProg.targetHighRun,
            isActiveInt,
            incomingProg.archivedAt,
            targetProgId,
          ]
        );
        await db.execute("DELETE FROM program_skills WHERE program_id = $1", [
          targetProgId,
        ]);
      } else {
        await db.execute(
          `INSERT INTO training_programs (
             id, name, discipline, description, goal_notes,
             weekly_minutes_target, target_match_average, target_high_run,
             is_active, archived_at, created_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            targetProgId,
            incomingProg.name,
            incomingProg.discipline,
            incomingProg.description,
            incomingProg.goalNotes,
            incomingProg.weeklyMinutesTarget,
            incomingProg.targetMatchAverage,
            incomingProg.targetHighRun,
            isActiveInt,
            incomingProg.archivedAt,
            incomingProg.createdAt ?? now,
          ]
        );
      }

      const assignedSkillIds = new Set<string>();
      for (const ps of incomingProg.skills) {
        const mappedById = ps.skillId
          ? skillIdMap.get(ps.skillId) ?? ps.skillId
          : undefined;
        const resolvedSkillId =
          mappedById && validSkillIds.has(mappedById)
            ? mappedById
            : ps.skillName
              ? skillIdByLowerName.get(ps.skillName.toLowerCase())
              : undefined;
        if (!resolvedSkillId || assignedSkillIds.has(resolvedSkillId)) continue;
        assignedSkillIds.add(resolvedSkillId);
        await db.execute(
          `INSERT INTO program_skills (
             program_id, skill_id, priority, target_mastery_pct, sort_order
           ) VALUES ($1, $2, $3, $4, $5)`,
          [
            targetProgId,
            resolvedSkillId,
            ps.priority,
            ps.targetMasteryPct,
            ps.sortOrder,
          ]
        );
      }
      programsUpserted += 1;
    }
  }

  let sessionsInserted = 0;
  for (const s of bundle.sessions) {
    const resolvedDrillId = drillIdMap.get(s.drillId) ?? s.drillId;
    const resolvedSkillId =
      validDrillToSkill.get(resolvedDrillId) ??
      skillIdMap.get(s.skillId) ??
      s.skillId;
    if (!validDrillToSkill.has(resolvedDrillId)) continue;

    const result = await db.execute(
      `INSERT OR IGNORE INTO training_sessions (
         id, skill_id, drill_id, session_group_id, duration_seconds, score, attempts, error_causes, notes, timestamp
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        s.id,
        resolvedSkillId,
        resolvedDrillId,
        s.sessionGroupId ?? null,
        s.durationSeconds,
        s.score,
        s.attempts,
        JSON.stringify(normalizeErrorCauses(s.errorCauses)),
        s.notes,
        s.timestamp,
      ]
    );
    sessionsInserted += result.rowsAffected ?? 0;
  }

  let matchesInserted = 0;
  for (const m of bundle.matches) {
    const result = await db.execute(
      `INSERT OR IGNORE INTO matches (
         id, game_modality, table_size, adversary_name, adversary_level,
         sets_played, points_scored, high_run, outcome, match_type, notes, timestamp
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        m.id,
        m.gameModality,
        m.tableSize,
        m.adversaryName,
        m.adversaryLevel,
        m.setsPlayed,
        m.pointsScored,
        m.highRun,
        parseMatchOutcome(m.outcome),
        parseMatchType(m.matchType),
        m.notes,
        m.timestamp,
      ]
    );
    matchesInserted += result.rowsAffected ?? 0;
  }

  return {
    skillsUpserted,
    drillsUpserted,
    programsUpserted,
    sessionsInserted,
    matchesInserted,
  };
}
