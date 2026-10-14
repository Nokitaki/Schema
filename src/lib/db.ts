import { DatabaseSync } from "node:sqlite";
import fs from "fs";
import path from "path";
import crypto from "crypto";

// Initialize the database connection
const dbPath = path.join(process.cwd(), ".data", "schema.db");
const db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");

export function initDb() {
  // Create tables if they don't exist
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      username TEXT UNIQUE NOT NULL,
      email TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      auth_provider TEXT NOT NULL DEFAULT 'local',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS schemas (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      source_dbml TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'public',
      is_source_of_truth BOOLEAN NOT NULL DEFAULT 0,
      forked_from_id TEXT REFERENCES schemas(id) ON DELETE SET NULL,
      owner_id TEXT NOT NULL REFERENCES users(id),
      pinned_tables TEXT,
      layout_positions TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS schema_remarks (
      id TEXT PRIMARY KEY,
      schema_id TEXT NOT NULL REFERENCES schemas(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      table_name TEXT NOT NULL,
      field_name TEXT,
      remark TEXT NOT NULL,
      updated_by TEXT NOT NULL REFERENCES users(id),
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(schema_id, target_type, table_name, field_name)
    );

    CREATE TABLE IF NOT EXISTS pull_requests (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      source_schema_id TEXT NOT NULL REFERENCES schemas(id) ON DELETE CASCADE,
      target_schema_id TEXT NOT NULL REFERENCES schemas(id) ON DELETE CASCADE,
      creator_id TEXT NOT NULL REFERENCES users(id),
      approver_id TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'open',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      reviewed_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS pull_request_items (
      id TEXT PRIMARY KEY,
      pull_request_id TEXT NOT NULL REFERENCES pull_requests(id) ON DELETE CASCADE,
      change_type TEXT NOT NULL,
      target_identifier TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      is_included BOOLEAN NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS schema_versions (
      id TEXT PRIMARY KEY,
      schema_id TEXT NOT NULL REFERENCES schemas(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      name TEXT,
      description TEXT NOT NULL,
      source_dbml TEXT NOT NULL,
      layout_positions TEXT,
      pinned_tables TEXT,
      created_by TEXT REFERENCES users(id),
      is_manual BOOLEAN NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      settings TEXT NOT NULL DEFAULT '{}',
      table_colors TEXT NOT NULL DEFAULT '{}',
      layout_positions TEXT NOT NULL DEFAULT '{}',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_schema_versions_lookup ON schema_versions(schema_id, version_number DESC);
  `);

  // Migrate schemas table if missing new columns
  try {
    const columns = db.prepare("PRAGMA table_info(schemas)").all() as any[];
    const colNames = columns.map((c) => c.name);
    if (!colNames.includes("pinned_tables")) {
      db.exec("ALTER TABLE schemas ADD COLUMN pinned_tables TEXT;");
    }
    if (!colNames.includes("layout_positions")) {
      db.exec("ALTER TABLE schemas ADD COLUMN layout_positions TEXT;");
    }
  } catch (e) {
    console.error("Migration error on schemas:", e);
  }

  // Migrate user_preferences table if missing layout_positions
  try {
    const prefCols = db.prepare("PRAGMA table_info(user_preferences)").all() as any[];
    const prefColNames = prefCols.map((c) => c.name);
    if (!prefColNames.includes("layout_positions")) {
      db.exec("ALTER TABLE user_preferences ADD COLUMN layout_positions TEXT NOT NULL DEFAULT '{}';");
    }
  } catch (e) {
    console.error("Migration error on user_preferences:", e);
  }

  // Migrate users table if missing email or auth_provider
  try {
    const userCols = db.prepare("PRAGMA table_info(users)").all() as any[];
    const userColNames = userCols.map((c) => c.name);
    if (!userColNames.includes("email")) {
      db.exec("ALTER TABLE users ADD COLUMN email TEXT;");
    }
    if (!userColNames.includes("auth_provider")) {
      db.exec("ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'local';");
    }
    // Update existing seeded users with email if null
    db.exec(`
      UPDATE users 
      SET email = username || '@schema.local' 
      WHERE email IS NULL OR email = '';
    `);
  } catch (e) {
    console.error("Migration error on users:", e);
  }

  // Seed Users
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (userCount.count === 0) {
    const insertUser = db.prepare(`
      INSERT OR IGNORE INTO users (id, name, username, email, password_hash, role, auth_provider)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    
    // Hash the default password using scrypt (inline to avoid circular dependency with auth.ts)
    function hashPasswordForSeed(password: string): string {
      const salt = crypto.randomBytes(16).toString("hex");
      const derivedKey = crypto.scryptSync(password, salt, 64);
      return `${salt}:${derivedKey.toString("hex")}`;
    }

    const defaultPasswordHash = hashPasswordForSeed("password123");

    for (let i = 1; i <= 7; i++) {
      // Each user gets a unique hash (different salt) for extra security
      const userHash = i === 1 ? defaultPasswordHash : hashPasswordForSeed("password123");
      insertUser.run(
        `user-${i}`,
        `User ${i}`,
        `user${i}`,
        `user${i}@schema.local`,
        userHash,
        i === 1 ? 'admin' : 'member',
        'local'
      );
    }
  }

  // Seed Canonical Schemas
  const schemaCount = db.prepare('SELECT COUNT(*) as count FROM schemas').get() as { count: number };
  if (schemaCount.count === 0) {
    const insertSchema = db.prepare(`
      INSERT OR IGNORE INTO schemas (id, name, description, source_dbml, visibility, is_source_of_truth, owner_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    try {
      const easaDbml = fs.readFileSync(path.join(process.cwd(), 'src', 'schema', 'EASA ERD.dbml'), 'utf8');
      insertSchema.run(
        'schema-easa',
        'EASA ERD',
        'Canonical EASA Entity Relationship Diagram',
        easaDbml,
        'public',
        1,
        'user-1' // Assign to user 1 as creator
      );
    } catch (e) {
      console.warn("Could not read EASA ERD.dbml for seeding", e);
    }

    try {
      const snowDbml = fs.readFileSync(path.join(process.cwd(), 'src', 'schema', 'SNow_ERD.dbml'), 'utf8');
      insertSchema.run(
        'schema-snow',
        'ServiceNow ERD',
        'Canonical ServiceNow Entity Relationship Diagram',
        snowDbml,
        'public',
        1,
        'user-1' // Assign to user 1 as creator
      );
    } catch (e) {
      console.warn("Could not read SNow_ERD.dbml for seeding", e);
    }
  }

  // Seed baseline version #1 for any schema that has 0 versions
  try {
    const existingSchemas = db.prepare("SELECT id, name, source_dbml, layout_positions, pinned_tables, owner_id FROM schemas").all() as any[];
    const checkVersion = db.prepare("SELECT COUNT(*) as count FROM schema_versions WHERE schema_id = ?");
    const insertVersion = db.prepare(`
      INSERT OR IGNORE INTO schema_versions (id, schema_id, version_number, name, description, source_dbml, layout_positions, pinned_tables, created_by, is_manual)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    for (const s of existingSchemas) {
      const vCount = checkVersion.get(s.id) as { count: number };
      if (vCount.count === 0 && s.source_dbml) {
        insertVersion.run(
          `v-${s.id}-1`,
          s.id,
          1,
          "v1.0 Baseline",
          "Initial baseline snapshot",
          s.source_dbml,
          s.layout_positions || null,
          s.pinned_tables || null,
          s.owner_id || "user-1"
        );
      }
    }
  } catch (e) {
    console.error("Baseline version seeding error:", e);
  }
}

// Automatically initialize schema and seed data on module import
initDb();

export interface SchemaVersionRecord {
  id: string;
  schema_id: string;
  version_number: number;
  name: string | null;
  description: string;
  source_dbml: string;
  layout_positions: string | null;
  pinned_tables: string | null;
  created_by: string | null;
  created_by_name?: string | null;
  is_manual: number | boolean;
  created_at: string;
}

export interface UserPreferencesRecord {
  user_id: string;
  settings: Record<string, any>;
  table_colors: Record<string, Record<string, string>>;
  layout_positions: Record<string, Record<string, { x: number; y: number }>>;
  updated_at: string;
}

export const DEFAULT_USER_SETTINGS = {
  visibilityZoom: 50,
  jumpZoom: 100,
  showNotes: true,
  showMinimap: true,
  relationshipNotation: "crowsfoot",
  tableDisplayMode: "all",
  showDetails: true,
  hideUnlinked: false,
  editorMode: "docked",
  editorExpanded: false,
  editorWidth: 420,
  detailsCardIsExpanded: false,
  detailsCardWidth: 380,
};

export function getUserPreferences(userId: string): UserPreferencesRecord {
  try {
    const row = db.prepare("SELECT * FROM user_preferences WHERE user_id = ?").get(userId) as any;
    if (row) {
      let parsedSettings = DEFAULT_USER_SETTINGS;
      let parsedColors = {};
      let parsedPositions = {};
      try {
        if (row.settings) parsedSettings = { ...DEFAULT_USER_SETTINGS, ...JSON.parse(row.settings) };
      } catch {}
      try {
        if (row.table_colors) parsedColors = JSON.parse(row.table_colors);
      } catch {}
      try {
        if (row.layout_positions) parsedPositions = JSON.parse(row.layout_positions);
      } catch {}
      return {
        user_id: row.user_id,
        settings: parsedSettings,
        table_colors: parsedColors,
        layout_positions: parsedPositions,
        updated_at: row.updated_at,
      };
    }

    // Create default preference row if user exists
    const userExists = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
    if (userExists) {
      const defaultSettingsStr = JSON.stringify(DEFAULT_USER_SETTINGS);
      const defaultColorsStr = JSON.stringify({});
      const defaultPositionsStr = JSON.stringify({});
      db.prepare(`
        INSERT INTO user_preferences (user_id, settings, table_colors, layout_positions)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id) DO NOTHING
      `).run(userId, defaultSettingsStr, defaultColorsStr, defaultPositionsStr);
    }

    return {
      user_id: userId,
      settings: DEFAULT_USER_SETTINGS,
      table_colors: {},
      layout_positions: {},
      updated_at: new Date().toISOString(),
    };
  } catch (e) {
    console.error("Error getting user preferences:", e);
    return {
      user_id: userId,
      settings: DEFAULT_USER_SETTINGS,
      table_colors: {},
      layout_positions: {},
      updated_at: new Date().toISOString(),
    };
  }
}

export function upsertUserPreferences(
  userId: string,
  data: {
    settings?: Record<string, any>;
    table_colors?: Record<string, Record<string, string>>;
    layout_positions?: Record<string, Record<string, { x: number; y: number }>>;
  }
): UserPreferencesRecord {
  const current = getUserPreferences(userId);
  const nextSettings = data.settings ? { ...current.settings, ...data.settings } : current.settings;
  let nextColors = current.table_colors;
  if (data.table_colors) {
    // Merge schema-level color overrides
    nextColors = { ...current.table_colors };
    for (const [schemaId, schemaColors] of Object.entries(data.table_colors)) {
      nextColors[schemaId] = {
        ...(nextColors[schemaId] || {}),
        ...schemaColors,
      };
      // Clean up empty string or null values (deletions)
      for (const [key, val] of Object.entries(nextColors[schemaId])) {
        if (!val) {
          delete nextColors[schemaId][key];
        }
      }
    }
  }

  let nextPositions = current.layout_positions;
  if (data.layout_positions) {
    nextPositions = { ...current.layout_positions };
    for (const [schemaId, schemaPositions] of Object.entries(data.layout_positions)) {
      nextPositions[schemaId] = {
        ...(nextPositions[schemaId] || {}),
        ...schemaPositions,
      };
    }
  }

  const settingsStr = JSON.stringify(nextSettings);
  const colorsStr = JSON.stringify(nextColors);
  const positionsStr = JSON.stringify(nextPositions);

  const userExists = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
  if (userExists) {
    db.prepare(`
      INSERT INTO user_preferences (user_id, settings, table_colors, layout_positions, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id) DO UPDATE SET
        settings = excluded.settings,
        table_colors = excluded.table_colors,
        layout_positions = excluded.layout_positions,
        updated_at = CURRENT_TIMESTAMP
    `).run(userId, settingsStr, colorsStr, positionsStr);
  }

  return {
    user_id: userId,
    settings: nextSettings,
    table_colors: nextColors,
    layout_positions: nextPositions,
    updated_at: new Date().toISOString(),
  };
}

export default db;
