import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

/**
 * Dev-server-only SQLite bridge for browser preview (`npm run dev`).
 * Loads the one-time local `dev-mock/caromcoach-mock.db` file via Node's built-in
 * `node:sqlite`. Because `configureServer` only runs during `vite` dev server,
 * nothing here is ever bundled into `dist/` or the Tauri/Android APK.
 */
function devMockSqlitePlugin(): Plugin {
  return {
    name: "caromcoach-dev-mock-sqlite",
    apply: "serve",
    async configureServer(server) {
      const dbPath = path.resolve(
        process.cwd(),
        "dev-mock",
        "caromcoach-mock.db"
      );

      // Lazily open so `npm run dev` still works even if the mock DB isn't created yet
      let db: {
        prepare: (sql: string) => {
          all: (...params: unknown[]) => unknown[];
          run: (...params: unknown[]) => { changes?: number | bigint };
        };
        close: () => void;
      } | null = null;

      async function getDevDb() {
        if (db) return db;
        if (!fs.existsSync(dbPath)) {
          throw new Error(
            `Dev mock SQLite DB not found at ${dbPath}. Run "npm run dev:seed-mock-db" first.`
          );
        }
        const sqlite = await import("node:sqlite");
        const instance = new sqlite.DatabaseSync(dbPath);
        instance.exec("PRAGMA foreign_keys = ON;");
        // Ensure v4/v5 tables & columns exist even on an older dev-mock DB
        const sessionCols = instance
          .prepare("PRAGMA table_info(training_sessions)")
          .all() as Array<{ name?: string }>;
        if (!sessionCols.some((c) => c.name === "session_group_id")) {
          instance.exec(
            "ALTER TABLE training_sessions ADD COLUMN session_group_id TEXT; CREATE INDEX IF NOT EXISTS idx_sessions_group_id ON training_sessions(session_group_id);"
          );
        }
        instance.exec(`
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
        `);
        db = instance as unknown as typeof db;
        return db!;
      }

      server.httpServer?.once("close", () => {
        try {
          db?.close();
        } catch {
          // ignore close errors
        }
        db = null;
      });

      server.middlewares.use(async (req, res, next) => {
        if (
          req.method !== "POST" ||
          (req.url !== "/__dev_sqlite/select" &&
            req.url !== "/__dev_sqlite/execute")
        ) {
          return next();
        }

        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const body = JSON.parse(
            Buffer.concat(chunks).toString("utf8") || "{}"
          ) as { query?: string; bindValues?: unknown[] };

          if (typeof body.query !== "string") {
            res.statusCode = 400;
            res.end("Missing SQL query");
            return;
          }

          // Translate @tauri-apps/plugin-sql $1/$2 positional syntax to SQLite ?1/?2
          const translatedSql = body.query.replace(/\$(\d+)/g, "?$1");
          const params = Array.isArray(body.bindValues)
            ? body.bindValues.map((v) => (v === undefined ? null : v))
            : [];

          const conn = await getDevDb();
          const stmt = conn.prepare(translatedSql);

          if (req.url === "/__dev_sqlite/select") {
            const rows = stmt.all(...params);
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(rows));
          } else {
            const info = stmt.run(...params);
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({ rowsAffected: Number(info.changes ?? 0) })
            );
          }
        } catch (err) {
          res.statusCode = 500;
          res.end(err instanceof Error ? err.message : String(err));
        }
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(async () => ({
  plugins: [react(), tailwindcss(), devMockSqlitePlugin()],

  // Vite options tailored for Tauri development (desktop & mobile)
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**", "**/dev-mock/**"],
    },
  },
}));
