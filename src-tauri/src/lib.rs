use tauri_plugin_sql::{Migration, MigrationKind};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![Migration {
        version: 1,
        description: "init_caromcoach_schema",
        sql: "
            CREATE TABLE IF NOT EXISTS skills (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT DEFAULT '',
                icon TEXT NOT NULL DEFAULT '🎯',
                priority INTEGER NOT NULL DEFAULT 10,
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
                instruction_url TEXT,
                created_at INTEGER NOT NULL,
                FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS training_sessions (
                id TEXT PRIMARY KEY,
                skill_id TEXT NOT NULL,
                drill_id TEXT NOT NULL,
                duration_seconds INTEGER NOT NULL,
                score INTEGER NOT NULL,
                attempts INTEGER,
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
                notes TEXT DEFAULT '',
                timestamp INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_drills_skill_id ON drills(skill_id);
            CREATE INDEX IF NOT EXISTS idx_sessions_drill_ts ON training_sessions(drill_id, timestamp DESC);
            CREATE INDEX IF NOT EXISTS idx_sessions_ts ON training_sessions(timestamp DESC);
            CREATE INDEX IF NOT EXISTS idx_matches_modality_ts ON matches(game_modality, timestamp ASC);
        ",
        kind: MigrationKind::Up,
    },
    Migration {
        version: 2,
        description: "add_modalities_and_archiving",
        sql: "
            ALTER TABLE skills ADD COLUMN modalities TEXT NOT NULL DEFAULT '[]';
            ALTER TABLE skills ADD COLUMN archived_at INTEGER;
            ALTER TABLE drills ADD COLUMN modalities TEXT NOT NULL DEFAULT '[]';
            ALTER TABLE drills ADD COLUMN archived_at INTEGER;
            CREATE INDEX IF NOT EXISTS idx_skills_archived ON skills(archived_at);
            CREATE INDEX IF NOT EXISTS idx_drills_archived ON drills(archived_at);
        ",
        kind: MigrationKind::Up,
    },
    Migration {
        version: 3,
        description: "add_analytics_fields",
        sql: "
            ALTER TABLE training_sessions ADD COLUMN error_causes TEXT NOT NULL DEFAULT '[]';
            ALTER TABLE matches ADD COLUMN outcome TEXT;
            ALTER TABLE matches ADD COLUMN match_type TEXT NOT NULL DEFAULT 'Friendly';
        ",
        kind: MigrationKind::Up,
    },
    Migration {
        version: 4,
        description: "add_session_group_id",
        sql: "
            ALTER TABLE training_sessions ADD COLUMN session_group_id TEXT;
            CREATE INDEX IF NOT EXISTS idx_sessions_group_id ON training_sessions(session_group_id);
        ",
        kind: MigrationKind::Up,
    },
    Migration {
        version: 5,
        description: "add_training_programs",
        sql: "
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

            CREATE INDEX IF NOT EXISTS idx_programs_archived ON training_programs(archived_at);
            CREATE INDEX IF NOT EXISTS idx_program_skills_skill ON program_skills(skill_id);
        ",
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:caromcoach.db", migrations)
                .build(),
        )
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
