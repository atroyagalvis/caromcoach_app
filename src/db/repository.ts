import Database from "@tauri-apps/plugin-sql";
import type {
  Difficulty,
  DrillSummary,
  EvaluationType,
  MatchRecord,
  Skill,
  TrainingSession,
} from "../types.ts";

const DB_URL = "sqlite:caromcoach.db";

let dbInstance: Database | null = null;
let dbPromise: Promise<Database> | null = null;

function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function getDb(): Promise<Database> {
  if (dbInstance) return dbInstance;
  if (!dbPromise) {
    dbPromise = (async () => {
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
  has_instruction_image: number;
  created_at: number;
}

interface SessionRow {
  id: string;
  skill_id: string;
  drill_id: string;
  duration_seconds: number;
  score: number;
  attempts: number | null;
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
  notes: string | null;
  timestamp: number;
}

export async function getSkillsWithDrills(): Promise<Skill[]> {
  const db = await getDb();
  const [skillRows, drillRows] = await Promise.all([
    db.select<SkillRow[]>(
      "SELECT id, name, description, icon, priority, created_at FROM skills ORDER BY priority DESC, name ASC"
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
         CASE WHEN instruction_url IS NOT NULL AND instruction_url != '' THEN 1 ELSE 0 END AS has_instruction_image,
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
      hasInstructionImage: row.has_instruction_image === 1,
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
    createdAt: row.created_at,
    drills: drillsBySkill.get(row.id) ?? [],
  }));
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

export interface UpdateDrillInput {
  id: string;
  name: string;
  description: string;
  difficulty: Difficulty;
  evaluationType: EvaluationType;
  targetValue: number;
  attemptsPerSet: number | null;
  instructionUrl?: string | null;
}

export async function updateDrill(input: UpdateDrillInput): Promise<void> {
  const db = await getDb();
  if (input.instructionUrl !== undefined) {
    await db.execute(
      `UPDATE drills
       SET name = $1,
           description = $2,
           difficulty = $3,
           evaluation_type = $4,
           target_value = $5,
           attempts_per_set = $6,
           instruction_url = $7
       WHERE id = $8`,
      [
        input.name.trim(),
        input.description.trim(),
        input.difficulty,
        input.evaluationType,
        input.targetValue,
        input.attemptsPerSet,
        input.instructionUrl,
        input.id,
      ]
    );
  } else {
    await db.execute(
      `UPDATE drills
       SET name = $1,
           description = $2,
           difficulty = $3,
           evaluation_type = $4,
           target_value = $5,
           attempts_per_set = $6
       WHERE id = $7`,
      [
        input.name.trim(),
        input.description.trim(),
        input.difficulty,
        input.evaluationType,
        input.targetValue,
        input.attemptsPerSet,
        input.id,
      ]
    );
  }
}

export async function getTrainingSessions(): Promise<TrainingSession[]> {
  const db = await getDb();
  const rows = await db.select<SessionRow[]>(
    `SELECT id, skill_id, drill_id, duration_seconds, score, attempts, notes, timestamp
     FROM training_sessions
     ORDER BY timestamp DESC`
  );
  return rows.map((row) => ({
    id: row.id,
    skillId: row.skill_id,
    drillId: row.drill_id,
    durationSeconds: row.duration_seconds,
    score: row.score,
    attempts: row.attempts,
    notes: row.notes ?? "",
    timestamp: row.timestamp,
  }));
}

export interface AddTrainingSessionInput {
  skillId: string;
  drillId: string;
  durationSeconds: number;
  score: number;
  attempts: number | null;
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
    durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
    score: Math.max(0, Math.round(input.score)),
    attempts:
      input.attempts !== null ? Math.max(0, Math.round(input.attempts)) : null,
    notes: input.notes.trim(),
    timestamp: input.timestamp ?? Date.now(),
  };

  await db.execute(
    `INSERT INTO training_sessions (
       id, skill_id, drill_id, duration_seconds, score, attempts, notes, timestamp
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      session.id,
      session.skillId,
      session.drillId,
      session.durationSeconds,
      session.score,
      session.attempts,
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
                sets_played, points_scored, high_run, notes, timestamp
         FROM matches
         ORDER BY timestamp DESC
         LIMIT $1`
      : `SELECT id, game_modality, table_size, adversary_name, adversary_level,
                sets_played, points_scored, high_run, notes, timestamp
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
    notes: (input.notes ?? "").trim(),
    timestamp: input.timestamp ?? Date.now(),
  };

  await db.execute(
    `INSERT INTO matches (
       id, game_modality, table_size, adversary_name, adversary_level,
       sets_played, points_scored, high_run, notes, timestamp
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      match.id,
      match.gameModality,
      match.tableSize,
      match.adversaryName,
      match.adversaryLevel,
      match.setsPlayed,
      match.pointsScored,
      match.highRun,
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
