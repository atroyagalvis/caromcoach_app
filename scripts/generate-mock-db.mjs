/**
 * Dev-only one-time SQLite mock database generator for CaromCoach.
 *
 * Writes `dev-mock/caromcoach-mock.db` using Node's built-in `node:sqlite`.
 * This file is strictly for local browser preview (`npm run dev`) and is
 * gitignored and NEVER bundled into `dist/` or the Tauri/Android APK.
 *
 * Usage:
 *   npm run dev:seed-mock-db
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const OUT_DIR = path.resolve(process.cwd(), "dev-mock");
const DB_PATH = path.join(OUT_DIR, "caromcoach-mock.db");

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

// Deterministic PRNG (Mulberry32) so mock insights are reproducible
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const suffix of ["", "-wal", "-shm"]) {
    const target = `${DB_PATH}${suffix}`;
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA foreign_keys = ON;");

  // Exact v1 + v2 + v3 schema matching src-tauri/src/lib.rs
  db.exec(`
    CREATE TABLE IF NOT EXISTS skills (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      icon TEXT NOT NULL DEFAULT '🎯',
      priority INTEGER NOT NULL DEFAULT 10,
      modalities TEXT NOT NULL DEFAULT '[]',
      archived_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS drills (
      id TEXT PRIMARY KEY,
      skill_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      difficulty TEXT NOT NULL CHECK(difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
      evaluation_type TEXT NOT NULL CHECK(evaluation_type IN ('success_rate', 'streak', 'high_score')),
      target_value INTEGER NOT NULL,
      attempts_per_set INTEGER,
      modalities TEXT NOT NULL DEFAULT '[]',
      instruction_url TEXT,
      archived_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS training_sessions (
      id TEXT PRIMARY KEY,
      skill_id TEXT NOT NULL,
      drill_id TEXT NOT NULL,
      session_group_id TEXT,
      duration_seconds INTEGER NOT NULL,
      score INTEGER NOT NULL,
      attempts INTEGER,
      error_causes TEXT NOT NULL DEFAULT '[]',
      notes TEXT DEFAULT '',
      timestamp INTEGER NOT NULL,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE,
      FOREIGN KEY (drill_id) REFERENCES drills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      game_modality TEXT NOT NULL,
      table_size TEXT NOT NULL,
      adversary_name TEXT NOT NULL,
      adversary_level TEXT NOT NULL,
      sets_played INTEGER NOT NULL,
      points_scored INTEGER NOT NULL,
      high_run INTEGER NOT NULL,
      outcome TEXT,
      match_type TEXT NOT NULL DEFAULT 'Friendly',
      notes TEXT DEFAULT '',
      timestamp INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS training_programs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      discipline TEXT,
      description TEXT DEFAULT '',
      goal_notes TEXT DEFAULT '',
      weekly_minutes_target INTEGER,
      target_match_average REAL,
      target_high_run INTEGER,
      is_active INTEGER NOT NULL DEFAULT 0,
      archived_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS program_skills (
      program_id TEXT NOT NULL,
      skill_id TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 10,
      target_mastery_pct INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (program_id, skill_id),
      FOREIGN KEY (program_id) REFERENCES training_programs(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_drills_skill_id ON drills(skill_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_drill_ts ON training_sessions(drill_id, timestamp DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_ts ON training_sessions(timestamp DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_group_id ON training_sessions(session_group_id);
    CREATE INDEX IF NOT EXISTS idx_matches_modality_ts ON matches(game_modality, timestamp ASC);
    CREATE INDEX IF NOT EXISTS idx_skills_archived ON skills(archived_at);
    CREATE INDEX IF NOT EXISTS idx_drills_archived ON drills(archived_at);
    CREATE INDEX IF NOT EXISTS idx_programs_archived ON training_programs(archived_at);
    CREATE INDEX IF NOT EXISTS idx_program_skills_skill ON program_skills(skill_id);
  `);

  const now = Date.now();
  const createdAt = now - 130 * DAY_MS;
  const rand = mulberry32(20260303);

  // 7 realistic Le Billard par l'erreur skills with intentional priority weights
  const skills = [
    {
      id: "skl_lunettes",
      name: "Billes en lunettes",
      icon: "🎯",
      priority: 25,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2"],
      description:
        "Close-quarters control, passages, and delicate gather setups.",
    },
    {
      id: "skl_rappel_long",
      name: "Rappels de long",
      icon: "📐",
      priority: 25,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2", "1 bande"],
      description:
        "Length-gather reference patterns across the 67 diagrams.",
    },
    {
      id: "skl_serie",
      name: "La série",
      icon: "🔥",
      priority: 22,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2", "1 bande"],
      description: "Structured series play, capture rates, and risk management.",
    },
    {
      id: "skl_americaine",
      name: "Prises d'américaine",
      icon: "🧭",
      priority: 20,
      modalities: ["Libre"],
      description: "Rail-nurse capture figures and américaine geometry.",
    },
    {
      id: "skl_geste",
      name: "Technique gestuelle",
      icon: "⚡",
      priority: 18,
      modalities: ["Libre", "1 bande", "3 bandes", "Cadre 42/2", "Cadre 47/2"],
      description: "Cue straightness, low-tip strike quality, and energy control.",
    },
    {
      id: "skl_rappel_large",
      name: "Rappels de large",
      icon: "📏",
      priority: 16,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2", "1 bande"],
      description: "Width-gather patterns and speed harmony.",
    },
    {
      id: "skl_attente",
      name: "Points d'attente",
      icon: "🎱",
      priority: 14,
      modalities: ["Libre", "1 bande", "3 bandes", "Cadre 42/2", "Cadre 47/2"],
      description: "Open-table solution discovery and decision calibration.",
    },
    {
      id: "skl_mental",
      name: "Protocole mental",
      icon: "🧠",
      priority: 10,
      modalities: ["Libre", "1 bande", "3 bandes", "Cadre 42/2", "Cadre 47/2"],
      description: "Pre-shot protocol consistency and cushion-point commitment.",
    },
  ];

  const drills = [
    // Billes en lunettes — STORYLINE: Healthy steady progression (45% -> 88%)
    {
      id: "drl_lun_1",
      skillId: "skl_lunettes",
      name: "Lunettes #1 — 15 Objectives",
      difficulty: "Beginner",
      evaluationType: "success_rate",
      targetValue: 12,
      attemptsPerSet: 15,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2"],
    },
    {
      id: "drl_lun_2",
      skillId: "skl_lunettes",
      name: "Lunettes #2 — Perpendicular Setup",
      difficulty: "Intermediate",
      evaluationType: "success_rate",
      targetValue: 8,
      attemptsPerSet: 10,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2"],
    },
    {
      id: "drl_lun_ligne",
      skillId: "skl_lunettes",
      name: "La petite ligne (Short-Rail Nurse)",
      difficulty: "Beginner",
      evaluationType: "high_score",
      targetValue: 15,
      attemptsPerSet: null,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2"],
    },

    // Rappels de long — STORYLINE: Active Bottleneck / Plateau (~50%, mostly Conception errors)
    {
      id: "drl_rl_stage1",
      skillId: "skl_rappel_long",
      name: "Rappel long — Stage 1 Visual Memory",
      difficulty: "Beginner",
      evaluationType: "success_rate",
      targetValue: 24,
      attemptsPerSet: 34,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2", "1 bande"],
    },
    {
      id: "drl_rl_stage2",
      skillId: "skl_rappel_long",
      name: "Rappel long — Stage 2 Mastery (10 Reps)",
      difficulty: "Intermediate",
      evaluationType: "success_rate",
      targetValue: 7,
      attemptsPerSet: 10,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2", "1 bande"],
    },
    {
      id: "drl_rl_stage3",
      skillId: "skl_rappel_long",
      name: "Rappel long — Stage 3 Exploring Limits",
      difficulty: "Advanced",
      evaluationType: "success_rate",
      targetValue: 7,
      attemptsPerSet: 10,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2", "1 bande"],
    },

    // La série — STORYLINE: Over-practiced comfort zone (~35% of actual practice time vs 15% target)
    {
      id: "drl_ser_record",
      skillId: "skl_serie",
      name: "La série « record »",
      difficulty: "Intermediate",
      evaluationType: "high_score",
      targetValue: 50,
      attemptsPerSet: null,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2", "1 bande"],
    },
    {
      id: "drl_ser_prise",
      skillId: "skl_serie",
      name: "Série « % de prise » — Américaine",
      difficulty: "Intermediate",
      evaluationType: "success_rate",
      targetValue: 9,
      attemptsPerSet: 10,
      modalities: ["Libre"],
    },
    {
      id: "drl_ser_rapide",
      skillId: "skl_serie",
      name: "Série rapide (15-Min Instinct)",
      difficulty: "Intermediate",
      evaluationType: "high_score",
      targetValue: 60,
      attemptsPerSet: null,
      modalities: ["Libre", "Cadre 42/2", "1 bande"],
    },
    {
      id: "drl_ser_pour2",
      skillId: "skl_serie",
      name: "Série « pour deux » (2-Pt Survival)",
      difficulty: "Intermediate",
      evaluationType: "success_rate",
      targetValue: 7,
      attemptsPerSet: 10,
      modalities: ["Libre", "1 bande", "3 bandes", "Cadre 42/2"],
    },

    // Prises d'américaine — STORYLINE: Mastered (>90%) then untouched for 24 days (Rust Risk!)
    {
      id: "drl_am_s1",
      skillId: "skl_americaine",
      name: "Prises d'américaine — Figs. 1-22",
      difficulty: "Beginner",
      evaluationType: "success_rate",
      targetValue: 16,
      attemptsPerSet: 22,
      modalities: ["Libre"],
    },
    {
      id: "drl_am_s2",
      skillId: "skl_americaine",
      name: "Prises d'américaine — 10-Rep Mastery",
      difficulty: "Intermediate",
      evaluationType: "success_rate",
      targetValue: 7,
      attemptsPerSet: 10,
      modalities: ["Libre"],
    },

    // Technique gestuelle — STORYLINE: Neglected high-priority fundamental (low mastery, 34d stale, Technique errors)
    {
      id: "drl_ges_retro",
      skillId: "skl_geste",
      name: "Gamme de rétro — 1-Mark Scale",
      difficulty: "Beginner",
      evaluationType: "streak",
      targetValue: 6,
      attemptsPerSet: null,
      modalities: ["Libre", "1 bande", "3 bandes", "Cadre 42/2", "Cadre 47/2"],
    },
    {
      id: "drl_ges_paper",
      skillId: "skl_geste",
      name: "Paper-Target Rail Straightness",
      difficulty: "Beginner",
      evaluationType: "success_rate",
      targetValue: 7,
      attemptsPerSet: 10,
      modalities: ["Libre", "1 bande", "3 bandes", "Cadre 42/2", "Cadre 47/2"],
    },
    {
      id: "drl_ges_power",
      skillId: "skl_geste",
      name: "High-Power Full-Hit Precision",
      difficulty: "Advanced",
      evaluationType: "success_rate",
      targetValue: 3,
      attemptsPerSet: 10,
      modalities: ["Libre", "1 bande", "Cadre 42/2"],
    },

    // Rappels de large — STORYLINE: Moderate steady improvement
    {
      id: "drl_rlg_s2",
      skillId: "skl_rappel_large",
      name: "Rappels de large — 10-Rep Focus",
      difficulty: "Intermediate",
      evaluationType: "success_rate",
      targetValue: 7,
      attemptsPerSet: 10,
      modalities: ["Libre", "Cadre 42/2", "Cadre 47/2", "1 bande"],
    },
    {
      id: "drl_rlg_s3",
      skillId: "skl_rappel_large",
      name: "Rappels de large — Position Limits",
      difficulty: "Advanced",
      evaluationType: "success_rate",
      targetValue: 7,
      attemptsPerSet: 10,
      modalities: ["Libre", "Cadre 42/2", "1 bande"],
    },

    // Points d'attente — STORYLINE: Recent regression (was 78%, dipped to 48% recently!)
    {
      id: "drl_att_full",
      skillId: "skl_attente",
      name: "Points d'attente — Full Table",
      difficulty: "Intermediate",
      evaluationType: "success_rate",
      targetValue: 7,
      attemptsPerSet: 10,
      modalities: ["Libre", "1 bande", "3 bandes", "Cadre 42/2", "Cadre 47/2"],
    },
    {
      id: "drl_att_half",
      skillId: "skl_attente",
      name: "Points d'attente — Half Distance",
      difficulty: "Intermediate",
      evaluationType: "success_rate",
      targetValue: 7,
      attemptsPerSet: 10,
      modalities: ["Libre", "1 bande", "3 bandes", "Cadre 42/2"],
    },

    // Protocole mental — STORYLINE: Streak drill climbing steadily, Mental errors decreasing
    {
      id: "drl_men_proto",
      skillId: "skl_mental",
      name: "Série « protocole complet »",
      difficulty: "Intermediate",
      evaluationType: "streak",
      targetValue: 10,
      attemptsPerSet: null,
      modalities: ["Libre", "1 bande", "3 bandes", "Cadre 42/2", "Cadre 47/2"],
    },
    {
      id: "drl_men_cush",
      skillId: "skl_mental",
      name: "Cushion-Point 8-Case Diagnosis",
      difficulty: "Intermediate",
      evaluationType: "success_rate",
      targetValue: 7,
      attemptsPerSet: 10,
      modalities: ["Libre", "1 bande", "3 bandes", "Cadre 42/2"],
    },
  ];

  const insertSkill = db.prepare(`
    INSERT INTO skills (id, name, description, icon, priority, modalities, archived_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
  `);
  for (const s of skills) {
    insertSkill.run(
      s.id,
      s.name,
      s.description,
      s.icon,
      s.priority,
      JSON.stringify(s.modalities),
      createdAt
    );
  }

  const insertDrill = db.prepare(`
    INSERT INTO drills (
      id, skill_id, name, description, difficulty, evaluation_type,
      target_value, attempts_per_set, modalities, instruction_url, archived_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
  `);
  for (const d of drills) {
    insertDrill.run(
      d.id,
      d.skillId,
      d.name,
      `${d.name} (${d.difficulty})`,
      d.difficulty,
      d.evaluationType,
      d.targetValue,
      d.attemptsPerSet,
      JSON.stringify(d.modalities),
      createdAt
    );
  }

  const insertSession = db.prepare(`
    INSERT INTO training_sessions (
      id, skill_id, drill_id, duration_seconds, score, attempts, error_causes, notes, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let sesCounter = 1;
  function addSes({
    skillId,
    drillId,
    daysAgo,
    durationMin,
    score,
    attempts = null,
    errorCauses = [],
    notes = "",
  }) {
    const hourOffset = Math.floor(rand() * 5) + 14; // 14:00 - 19:00
    const ts = Math.round(now - daysAgo * DAY_MS - (20 - hourOffset) * HOUR_MS);
    insertSession.run(
      `ses_mock_${String(sesCounter++).padStart(3, "0")}`,
      skillId,
      drillId,
      Math.round(durationMin * 60),
      Math.round(score),
      attempts,
      JSON.stringify(errorCauses),
      notes,
      ts
    );
  }

  // 1. Billes en lunettes — steady strong improvement over 115 days (18 sessions)
  const lun1Days = [112, 104, 96, 86, 75, 63, 52, 41, 29, 18, 8, 2];
  lun1Days.forEach((d, idx) => {
    const progress = idx / (lun1Days.length - 1);
    const score = clamp(
      Math.round(6 + progress * 7 + (rand() - 0.5) * 2),
      5,
      15
    );
    const causes =
      score < 10
        ? ["Technique"]
        : score < 12
          ? ["Conception"]
          : [];
    const notes =
      idx === 0
        ? "Soft touch inconsistent on 3-cushion gathers"
        : idx === lun1Days.length - 1
          ? "Clean ball speed harmony, 13/15 felt effortless"
          : idx % 3 === 0
            ? "Slightly overhit the 2-cushion return"
            : "";
    addSes({
      skillId: "skl_lunettes",
      drillId: "drl_lun_1",
      daysAgo: d,
      durationMin: 18 + Math.round(rand() * 8),
      score,
      attempts: 15,
      errorCauses: causes,
      notes,
    });
  });

  const lun2Days = [92, 78, 60, 44, 24, 11, 3];
  lun2Days.forEach((d, idx) => {
    const progress = idx / (lun2Days.length - 1);
    const score = clamp(
      Math.round(4 + progress * 4.5 + (rand() - 0.5) * 1.4),
      3,
      10
    );
    addSes({
      skillId: "skl_lunettes",
      drillId: "drl_lun_2",
      daysAgo: d,
      durationMin: 15 + Math.round(rand() * 6),
      score,
      attempts: 10,
      errorCauses: score < 7 ? ["Conception"] : [],
      notes: idx === lun2Days.length - 1 ? "Passages much cleaner now" : "",
    });
  });

  const lunLigneDays = [100, 72, 48, 21, 5];
  lunLigneDays.forEach((d, idx) => {
    addSes({
      skillId: "skl_lunettes",
      drillId: "drl_lun_ligne",
      daysAgo: d,
      durationMin: 14 + Math.round(rand() * 5),
      score: 8 + idx * 3 + Math.round((rand() - 0.5) * 2),
      attempts: null,
      errorCauses: idx < 2 ? ["Technique"] : [],
      notes: idx === 4 ? "New personal best on petite ligne!" : "",
    });
  });

  // 2. Rappels de long — ACTIVE BOTTLENECK & PLATEAU (16 sessions, flat at ~48-55%, mostly Conception errors!)
  const rl2Days = [110, 99, 88, 77, 66, 55, 45, 36, 27, 19, 12, 6, 1];
  const rlNotes = [
    "Missed cushion contact point by 2cm on long rail",
    "Ball 2 arrived too fast — misjudged thickness",
    "Same plateau: over-spinning on third cushion",
    "Good cue delivery, wrong arrival angle on ball 3",
    "Stuck at 4/10 again — need to check Stage 1 reference",
  ];
  rl2Days.forEach((d, idx) => {
    // Flatlined around 3-4 out of 10 (target 7 => ~50-55% of target)
    const score = idx % 3 === 0 ? 3 : 4;
    addSes({
      skillId: "skl_rappel_long",
      drillId: "drl_rl_stage2",
      daysAgo: d,
      durationMin: 16 + Math.round(rand() * 7),
      score,
      attempts: 10,
      errorCauses:
        idx % 4 === 0 ? ["Conception", "Technique"] : ["Conception"],
      notes: rlNotes[idx % rlNotes.length],
    });
  });

  const rl3Days = [84, 58, 33, 15, 4];
  rl3Days.forEach((d, idx) => {
    addSes({
      skillId: "skl_rappel_long",
      drillId: "drl_rl_stage3",
      daysAgo: d,
      durationMin: 18,
      score: idx % 2 === 0 ? 3 : 2,
      attempts: 10,
      errorCauses: ["Conception", "Mental"],
      notes: "Angle limits still unclear when ball 2 is close to rail",
    });
  });

  // 3. La série — OVER-PRACTICED COMFORT ZONE (34 sessions, long durations => huge actual time share!)
  const serRecordDays = [
    116, 108, 101, 94, 87, 80, 73, 67, 61, 54, 47, 40, 34, 28, 22, 16, 10, 5, 1,
  ];
  serRecordDays.forEach((d, idx) => {
    const progress = idx / (serRecordDays.length - 1);
    const score = Math.round(24 + progress * 30 + (rand() - 0.5) * 10);
    addSes({
      skillId: "skl_serie",
      drillId: "drl_ser_record",
      daysAgo: d,
      durationMin: 30 + Math.round(rand() * 14),
      score: Math.max(12, score),
      attempts: null,
      errorCauses:
        score < 35 ? ["Mental"] : idx % 3 === 0 ? ["Conception"] : [],
      notes:
        score >= 50
          ? "Broke 50! Stayed calm after losing the américaine once"
          : idx % 4 === 0
            ? "Rushed shot #18 and lost position"
            : "",
    });
  });

  const serPriseDays = [105, 91, 76, 62, 49, 37, 25, 14, 7, 2];
  serPriseDays.forEach((d, idx) => {
    const progress = idx / (serPriseDays.length - 1);
    const score = clamp(Math.round(5 + progress * 3.8 + (rand() - 0.5)), 4, 10);
    addSes({
      skillId: "skl_serie",
      drillId: "drl_ser_prise",
      daysAgo: d,
      durationMin: 24 + Math.round(rand() * 10),
      score,
      attempts: 10,
      errorCauses: score < 8 ? ["Conception"] : [],
      notes: "",
    });
  });

  const serRapideDays = [95, 70, 46, 26, 13, 3];
  serRapideDays.forEach((d, idx) => {
    addSes({
      skillId: "skl_serie",
      drillId: "drl_ser_rapide",
      daysAgo: d,
      durationMin: 15,
      score: 42 + idx * 5 + Math.round((rand() - 0.5) * 6),
      attempts: null,
      errorCauses: idx < 2 ? ["Mental"] : [],
      notes: "Good rhythm in 15-min instinct block",
    });
  });

  // 4. Prises d'américaine — MASTERED (>90%) THEN UNTOUCHED FOR 26 DAYS (Rust Risk!)
  const am1Days = [114, 102, 89, 74, 59, 43, 28];
  am1Days.forEach((d, idx) => {
    const score = clamp(15 + Math.round(idx * 0.8), 14, 21);
    addSes({
      skillId: "skl_americaine",
      drillId: "drl_am_s1",
      daysAgo: d,
      durationMin: 18,
      score,
      attempts: 22,
      errorCauses: idx < 2 ? ["Conception"] : [],
      notes: idx === am1Days.length - 1 ? "20/22 — visual bank locked in" : "",
    });
  });

  const am2Days = [97, 81, 64, 46, 26];
  am2Days.forEach((d, idx) => {
    const score = clamp(6 + Math.round(idx * 0.7), 6, 9);
    addSes({
      skillId: "skl_americaine",
      drillId: "drl_am_s2",
      daysAgo: d,
      durationMin: 16,
      score,
      attempts: 10,
      errorCauses: [],
      notes: idx === am2Days.length - 1 ? "9/10 crisp rail arrival!" : "",
    });
  });

  // 5. Technique gestuelle — NEGLECTED HIGH-PRIORITY FUNDAMENTAL (low mastery, 34d stale, Technique errors!)
  addSes({
    skillId: "skl_geste",
    drillId: "drl_ges_retro",
    daysAgo: 106,
    durationMin: 12,
    score: 3,
    attempts: null,
    errorCauses: ["Technique"],
    notes: "Miscued on rung 4 — lifting cue tip at impact",
  });
  addSes({
    skillId: "skl_geste",
    drillId: "drl_ges_retro",
    daysAgo: 68,
    durationMin: 12,
    score: 3,
    attempts: null,
    errorCauses: ["Technique"],
    notes: "Still tight grip on longer draw gap",
  });
  addSes({
    skillId: "skl_geste",
    drillId: "drl_ges_paper",
    daysAgo: 85,
    durationMin: 10,
    score: 4,
    attempts: 10,
    errorCauses: ["Technique"],
    notes: "Noticeable slight right fauchage under medium power",
  });
  addSes({
    skillId: "skl_geste",
    drillId: "drl_ges_paper",
    daysAgo: 34,
    durationMin: 10,
    score: 4,
    attempts: 10,
    errorCauses: ["Technique"],
    notes: "Need more regular cue-straightness work",
  });
  addSes({
    skillId: "skl_geste",
    drillId: "drl_ges_power",
    daysAgo: 50,
    durationMin: 12,
    score: 1,
    attempts: 10,
    errorCauses: ["Technique"],
    notes: "Lost accuracy above medium speed",
  });

  // 6. Rappels de large — steady moderate progress
  const rlgDays = [103, 83, 65, 48, 31, 17, 7];
  rlgDays.forEach((d, idx) => {
    const score = clamp(Math.round(4 + idx * 0.65), 4, 8);
    addSes({
      skillId: "skl_rappel_large",
      drillId: "drl_rlg_s2",
      daysAgo: d,
      durationMin: 16,
      score,
      attempts: 10,
      errorCauses: score < 6 ? ["Conception"] : [],
      notes: "",
    });
  });

  // 7. Points d'attente — RECENT REGRESSION (started ~8/10, dropped to 4/10 recently!)
  const attDays = [109, 93, 79, 64, 51, 35, 21, 13, 6, 2];
  const attScores = [7, 8, 8, 7, 7, 6, 5, 5, 4, 4];
  attDays.forEach((d, idx) => {
    const score = attScores[idx];
    addSes({
      skillId: "skl_attente",
      drillId: "drl_att_full",
      daysAgo: d,
      durationMin: 15,
      score,
      attempts: 10,
      errorCauses:
        idx >= 6 ? ["Conception", "Mental"] : ["Conception"],
      notes:
        idx >= 6
          ? "Overthinking options and picking risky low-margin shots"
          : "Good pre-shot calibration",
    });
  });

  // 8. Protocole mental — Streak climbing, Mental errors fading out
  const menDays = [107, 90, 71, 53, 38, 23, 12, 4];
  const menScores = [4, 5, 6, 7, 7, 9, 10, 11];
  menDays.forEach((d, idx) => {
    addSes({
      skillId: "skl_mental",
      drillId: "drl_men_proto",
      daysAgo: d,
      durationMin: 14,
      score: menScores[idx],
      attempts: null,
      errorCauses: idx < 4 ? ["Mental"] : [],
      notes:
        idx === menDays.length - 1
          ? "11 consecutive shots with zero protocol skips"
          : idx < 3
            ? "Skipped cushion-point check on shot 5"
            : "",
    });
  });

  const cushDays = [82, 56, 30, 9];
  cushDays.forEach((d, idx) => {
    addSes({
      skillId: "skl_mental",
      drillId: "drl_men_cush",
      daysAgo: d,
      durationMin: 14,
      score: 5 + idx,
      attempts: 10,
      errorCauses: idx < 2 ? ["Conception", "Mental"] : [],
      notes: "",
    });
  });

  // --- MATCHES (36 matches across Libre, Cadre 42/2, 1 bande) ---
  // Planted patterns:
  //   * Upward rolling average over 120 days (correlating with steady practice)
  //   * Clear drop on 3.1m big table (~1.25 avg) vs 2.8m club table (~1.95 avg) in Libre
  //   * Clear Competition nerves (~1.35 avg) vs Friendly (~2.05 avg)
  //   * Drop vs Advanced/Pro opponents, higher win rate vs Beginner/Intermediate
  //   * Mix of explosive high-run matches and steady grinder matches
  const insertMatch = db.prepare(`
    INSERT INTO matches (
      id, game_modality, table_size, adversary_name, adversary_level,
      sets_played, points_scored, high_run, outcome, match_type, notes, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const libreMatches = [
    // [daysAgo, tableSize, adversary, level, innings, points, highRun, outcome, matchType, notes]
    [115, "2.8m", "Marc L.", "Intermediate", 32, 38, 7, "Loss", "Friendly", "Slow start, struggled on length gathers"],
    [107, "2.8m", "Paul D.", "Beginner", 26, 40, 8, "Win", "Friendly", "Comfortable win, solid petite ligne"],
    [99, "3.1m", "Henri V.", "Intermediate", 35, 34, 6, "Loss", "Competition", "Big table felt heavy; tense in tournament"],
    [91, "2.8m", "Luc B.", "Intermediate", 28, 42, 11, "Win", "Friendly", "Good rhythm after lunettes warmup"],
    [83, "3.1m", "Jean-Pierre", "Advanced", 30, 31, 5, "Loss", "Competition", "Rushed decisions under pressure"],
    [76, "2.8m", "Marc L.", "Intermediate", 25, 45, 9, "Win", "Friendly", "Very steady scoring every inning"],
    [69, "2.8m", "Claire M.", "Intermediate", 27, 46, 17, "Win", "Friendly", "One huge run of 17 carried the match"],
    [62, "3.1m", "Antoine R.", "Advanced", 34, 41, 8, "Loss", "Competition", "Better pace on 3.1m, missed 3 easy gathers"],
    [55, "2.8m", "Paul D.", "Beginner", 22, 45, 12, "Win", "Friendly", "Clean américaine capture x3"],
    [49, "2.8m", "Luc B.", "Intermediate", 24, 48, 10, "Win", "Friendly", "Consistent 2.00 moyenne!"],
    [43, "3.1m", "Henri V.", "Intermediate", 31, 40, 7, "Draw", "Competition", "Tight league match, salvaged draw on last inning"],
    [37, "2.8m", "Jean-Pierre", "Advanced", 26, 44, 14, "Loss", "Friendly", "Competitive vs strong player, missed closing point"],
    [32, "3.1m", "Sébastien K.", "Pro", 29, 32, 6, "Loss", "Competition", "Intimidated early, skipped mental protocol"],
    [27, "2.8m", "Marc L.", "Intermediate", 20, 45, 13, "Win", "Friendly", "Best steady match of the month"],
    [22, "2.8m", "Claire M.", "Intermediate", 21, 50, 21, "Win", "Friendly", "New match high run (21)!"],
    [17, "3.1m", "Antoine R.", "Advanced", 28, 42, 9, "Loss", "Competition", "Improving on 3.1m (1.50) despite loss"],
    [13, "2.8m", "Luc B.", "Intermediate", 19, 48, 15, "Win", "Friendly", "2.53 avg — lunettes drills paying off"],
    [9, "2.8m", "Jean-Pierre", "Advanced", 22, 50, 14, "Win", "Competition", "First tournament win vs Jean-Pierre!"],
    [5, "3.1m", "Henri V.", "Intermediate", 26, 42, 11, "Win", "Competition", "Stayed composed on 3.1m table"],
    [2, "2.8m", "Marc L.", "Intermediate", 18, 50, 16, "Win", "Friendly", "2.78 moyenne — crisp speed control"],
  ];

  const cadreMatches = [
    [104, "3.1m", "Antoine R.", "Advanced", 34, 30, 5, "Loss", "Friendly", "Still adjusting to balkline exits"],
    [86, "3.1m", "Henri V.", "Intermediate", 30, 34, 7, "Loss", "Competition", "Two balkline fouls cost the match"],
    [68, "2.8m", "Luc B.", "Intermediate", 25, 38, 9, "Win", "Friendly", "Good ligne entries on 2.8m"],
    [52, "3.1m", "Jean-Pierre", "Advanced", 29, 36, 8, "Loss", "Competition", "Better zone discipline"],
    [34, "2.8m", "Claire M.", "Intermediate", 22, 42, 11, "Win", "Friendly", "1.91 avg in Cadre 42/2"],
    [19, "3.1m", "Henri V.", "Intermediate", 26, 40, 10, "Win", "Competition", "Clean anchor turn saved the run"],
    [7, "2.8m", "Luc B.", "Intermediate", 20, 44, 13, "Win", "Friendly", "Strong 2.20 moyenne in Cadre"],
  ];

  const oneBandeMatches = [
    [96, "2.8m", "Marc L.", "Intermediate", 30, 24, 4, "Loss", "Friendly", "Struggled with cushion-first spin"],
    [72, "2.8m", "Paul D.", "Beginner", 26, 28, 6, "Win", "Friendly", "Better rail reading"],
    [45, "3.1m", "Jean-Pierre", "Advanced", 32, 26, 5, "Loss", "Competition", "3.1m rails played longer than expected"],
    [24, "2.8m", "Luc B.", "Intermediate", 24, 32, 7, "Win", "Friendly", "1.33 avg, steady 1-bande"],
    [10, "2.8m", "Marc L.", "Intermediate", 22, 34, 8, "Win", "Competition", "Best 1-bande match so far (1.55)"],
  ];

  let matCounter = 1;
  function insertMatchGroup(modality, rows) {
    for (const [
      daysAgo,
      tableSize,
      adversary,
      level,
      innings,
      points,
      highRun,
      outcome,
      matchType,
      notes,
    ] of rows) {
      const ts = Math.round(now - daysAgo * DAY_MS - 3 * HOUR_MS);
      insertMatch.run(
        `mat_mock_${String(matCounter++).padStart(3, "0")}`,
        modality,
        tableSize,
        adversary,
        level,
        innings,
        points,
        highRun,
        outcome,
        matchType,
        notes,
        ts
      );
    }
  }

  insertMatchGroup("Libre", libreMatches);
  insertMatchGroup("Cadre 42/2", cadreMatches);
  insertMatchGroup("1 bande", oneBandeMatches);

  // --- TRAINING PROGRAMS (2 realistic discipline-focused programs) ---
  const insertProgram = db.prepare(`
    INSERT INTO training_programs (
      id, name, discipline, description, goal_notes,
      weekly_minutes_target, target_match_average, target_high_run,
      is_active, archived_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `);
  const insertProgramSkill = db.prepare(`
    INSERT INTO program_skills (
      program_id, skill_id, priority, target_mastery_pct, sort_order
    ) VALUES (?, ?, ?, ?, ?)
  `);

  insertProgram.run(
    "prg_libre_saison",
    "Libre — Progression Saison",
    "Libre",
    "Full free-game syllabus targeting consistent américaine captures and length gathers.",
    "Hold 2.50 average on 2.8m club tables and break 25+ high run in competition.",
    180,
    2.5,
    25,
    1,
    createdAt
  );
  const libreProgramSkills = [
    ["skl_lunettes", 25, 85, 0],
    ["skl_rappel_long", 25, 80, 1],
    ["skl_americaine", 22, 85, 2],
    ["skl_serie", 20, 80, 3],
    ["skl_rappel_large", 16, 80, 4],
    ["skl_geste", 15, 80, 5],
    ["skl_mental", 12, 85, 6],
  ];
  for (const [skillId, prio, mastery, order] of libreProgramSkills) {
    insertProgramSkill.run("prg_libre_saison", skillId, prio, mastery, order);
  }

  insertProgram.run(
    "prg_3bandes_bases",
    "3 Bandes — Fondamentaux",
    "3 bandes",
    "Core stroke straightness, open-table solutions, and mental routine for 3-cushion.",
    "Build clean cue delivery and reach 0.50 average in club 3-cushion matches.",
    120,
    0.5,
    5,
    0,
    createdAt
  );
  const threeCushionProgramSkills = [
    ["skl_geste", 28, 85, 0],
    ["skl_attente", 24, 80, 1],
    ["skl_mental", 20, 85, 2],
    ["skl_serie", 14, 75, 3],
  ];
  for (const [skillId, prio, mastery, order] of threeCushionProgramSkills) {
    insertProgramSkill.run("prg_3bandes_bases", skillId, prio, mastery, order);
  }

  db.close();

  console.log(`Created one-time dev SQLite mock DB at: ${DB_PATH}`);
  console.log(
    `Seeded: ${skills.length} skills, ${drills.length} drills, 2 programs, ${sesCounter - 1} training sessions, ${matCounter - 1} matches.`
  );
}

main();
