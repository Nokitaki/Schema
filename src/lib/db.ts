import { DatabaseSync } from "node:sqlite";
import fs from "fs";
import path from "path";
import crypto from "crypto";

// Initialize the database connection
const dataDir = path.join(process.cwd(), ".data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "schema.db");

// Global singleton to prevent Next.js dev server reloads and parallel route evaluations
// from opening conflicting SQLite connections on Windows.
const globalForDb = globalThis as unknown as {
  db: DatabaseSync | undefined;
  dbInitialized: boolean | undefined;
};

const db: DatabaseSync = globalForDb.db ?? new DatabaseSync(dbPath);

if (!globalForDb.db) {
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  globalForDb.db = db;
}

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
      approver_id TEXT REFERENCES users(id),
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

    CREATE TABLE IF NOT EXISTS catalog_items (
      id TEXT PRIMARY KEY,
      schema_id TEXT REFERENCES schemas(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      tags TEXT NOT NULL DEFAULT '[]',
      description TEXT NOT NULL DEFAULT '',
      sql_query TEXT NOT NULL DEFAULT '',
      involved_tables TEXT NOT NULL DEFAULT '[]',
      involved_fields TEXT NOT NULL DEFAULT '[]',
      public_notes TEXT NOT NULL DEFAULT '',
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS catalog_user_notes (
      id TEXT PRIMARY KEY,
      catalog_item_id TEXT NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      private_note TEXT NOT NULL DEFAULT '',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(catalog_item_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS catalog_comments (
      id TEXT PRIMARY KEY,
      catalog_item_id TEXT NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      comment TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_schema_versions_lookup ON schema_versions(schema_id, version_number DESC);
    CREATE INDEX IF NOT EXISTS idx_catalog_category ON catalog_items(category);
    CREATE INDEX IF NOT EXISTS idx_catalog_user_notes ON catalog_user_notes(catalog_item_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_catalog_comments ON catalog_comments(catalog_item_id, created_at ASC);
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

  // Migrate pull_requests table if approver_id still has NOT NULL constraint from an earlier schema version
  try {
    const prCols = db.prepare("PRAGMA table_info(pull_requests)").all() as any[];
    const approverCol = prCols.find((c) => c.name === "approver_id");
    if (approverCol && approverCol.notnull === 1) {
      db.exec(`
        PRAGMA foreign_keys = OFF;
        CREATE TABLE pull_requests_migration (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT,
          source_schema_id TEXT NOT NULL REFERENCES schemas(id) ON DELETE CASCADE,
          target_schema_id TEXT NOT NULL REFERENCES schemas(id) ON DELETE CASCADE,
          creator_id TEXT NOT NULL REFERENCES users(id),
          approver_id TEXT REFERENCES users(id),
          status TEXT NOT NULL DEFAULT 'open',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          reviewed_at DATETIME
        );
        INSERT INTO pull_requests_migration (id, title, description, source_schema_id, target_schema_id, creator_id, approver_id, status, created_at, reviewed_at)
        SELECT id, title, description, source_schema_id, target_schema_id, creator_id, approver_id, status, created_at, reviewed_at FROM pull_requests;
        DROP TABLE pull_requests;
        ALTER TABLE pull_requests_migration RENAME TO pull_requests;
        PRAGMA foreign_keys = ON;
      `);
    }
  } catch (e) {
    console.error("Migration error on pull_requests:", e);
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

  // Seed Catalog Items
  try {
    const catalogCount = db.prepare("SELECT COUNT(*) as count FROM catalog_items").get() as { count: number };
    if (catalogCount.count === 0) {
      const insertCatalog = db.prepare(`
        INSERT INTO catalog_items (
          id, schema_id, title, category, tags, description, sql_query, involved_tables, involved_fields, public_notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insertCatalog.run(
        "cat-repeat-status",
        "schema-snow",
        "How to Query Repeat Order / Incident Status",
        "Status Mapping",
        JSON.stringify(["status", "repeat", "servicenow", "incidents"]),
        "Identifies repeat or recurring tickets and evaluates resolution states across ServiceNow incident management tables.\n\n### Business Rules\n- A ticket is deemed a 'repeat' if the same caller logged another ticket within a rolling 30-day window.\n- Tracks both `state` (overall operational state) and `incident_state` (sub-state code).\n\n### Visual Diagram Mapping\nRefer to the `incident` and `sys_user` tables in the ERD to see the caller foreign key reference (`incident.caller_id -> sys_user.sys_id`).",
        `-- Query repeat incidents and their current workflow state
SELECT 
    inc.number AS incident_number,
    inc.short_description,
    inc.state AS current_state,
    inc.incident_state,
    inc.caller_id,
    inc.sys_created_on,
    inc.resolved_at,
    COUNT(prev.sys_id) AS repeat_count
FROM incident inc
LEFT JOIN incident prev 
    ON prev.caller_id = inc.caller_id 
    AND prev.sys_created_on < inc.sys_created_on
    AND prev.sys_created_on >= datetime(inc.sys_created_on, '-30 days')
WHERE inc.category = 'Order Processing'
   OR inc.short_description LIKE '%repeat%'
GROUP BY inc.number, inc.short_description, inc.state, inc.incident_state, inc.caller_id, inc.sys_created_on, inc.resolved_at
HAVING COUNT(prev.sys_id) > 0
ORDER BY repeat_count DESC, inc.sys_created_on DESC;`,
        JSON.stringify(["incident", "sys_user"]),
        JSON.stringify(["incident.number", "incident.state", "incident.caller_id", "incident.sys_created_on"]),
        "Use SQLite `datetime(..., '-30 days')` or SQL Server `DATEADD(day, -30, ...)` depending on the target database environment.\n\nImages or architecture diagrams can be referenced here using Markdown `![Workflow Diagram](/diagrams/repeat-flow.png)`.",
        "user-1"
      );

      insertCatalog.run(
        "cat-shipped-mismatch",
        "schema-snow",
        "ServiceNow Shipped vs EASA Project Reconciliation",
        "Reconciliation",
        JSON.stringify(["reconciliation", "easa", "servicenow", "projects", "shipping"]),
        "Discrepancy check between ServiceNow Project (`pm_project`) records where delivery/shipping status is marked as 'Shipped', while EASA project delivery remains 'Pending' or unfulfilled.\n\n### Objective\nHighlight integration lag or missing webhook callbacks between the ServiceNow integration layer and EASA fulfillment.",
        `-- ServiceNow pm_project vs EASA project delivery discrepancy check
SELECT 
    sn.number AS snow_project_number,
    sn.u_tracking_number,
    sn.u_shipping_status AS snow_shipping_status,
    sn.u_shipped_date AS snow_shipped_date,
    ea.id AS easa_project_id,
    ea.status AS easa_current_status,
    ea.last_sync_time
FROM pm_project sn
INNER JOIN easa_projects ea 
    ON sn.correlation_id = ea.external_reference_id
WHERE sn.u_shipping_status = 'Shipped'
  AND ea.status != 'Delivered'
ORDER BY sn.u_shipped_date DESC;`,
        JSON.stringify(["pm_project", "easa_projects"]),
        JSON.stringify(["pm_project.u_shipping_status", "pm_project.correlation_id", "easa_projects.status"]),
        "Ensure `correlation_id` is populated in ServiceNow; if empty, match on project title and customer ID.",
        "user-1"
      );

      insertCatalog.run(
        "cat-state-transitions",
        "schema-snow",
        "Workflow State Transitions & Turnaround Durations",
        "Metrics",
        JSON.stringify(["metrics", "audit", "state", "sla"]),
        "Calculates time spent in each operational state using ServiceNow Metric Instances (`metric_instance`) or Audit logs.\n\n### Purpose\nIdentifies SLA bottlenecks where tickets linger in 'Awaiting Customer' or 'Pending Vendor' status.",
        `-- Audit record query for state changes and turnaround duration
SELECT 
    m.id AS metric_id,
    m.id_value AS ticket_number,
    m.field AS tracked_field,
    m.value AS state_entered,
    m.start AS entered_at,
    m.end AS exited_at,
    m.duration_seconds
FROM metric_instance m
WHERE m.definition = 'State Duration'
  AND m.start >= datetime('now', '-7 days')
ORDER BY m.id_value, m.start ASC;`,
        JSON.stringify(["metric_instance", "task"]),
        JSON.stringify(["metric_instance.value", "metric_instance.duration_seconds", "task.number"]),
        "Metric instance tables grow rapidly; always include a date boundary index check.",
        "user-1"
      );

      // Seed a public comment on cat-repeat-status
      db.prepare(`
        INSERT INTO catalog_comments (id, catalog_item_id, user_id, comment)
        VALUES (?, ?, ?, ?)
      `).run(
        "comment-1",
        "cat-repeat-status",
        "user-1",
        "Verified with Operations: the 30-day rolling window matches standard SLA metrics."
      );
    }
  } catch (e) {
    console.error("Catalog seeding error:", e);
  }
}

// Automatically initialize schema and seed data once on startup
if (!globalForDb.dbInitialized) {
  initDb();
  globalForDb.dbInitialized = true;
}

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
  showRemarksColumn: false,
  remarksTableWidth: 490,
  remarksColumnWidth: 200,
  tableRemarksWidths: {} as Record<string, number>,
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

// ---------------------------------------------------------------------------
// Query Catalog & Knowledge Base
// ---------------------------------------------------------------------------

export interface CatalogItemRecord {
  id: string;
  schema_id: string | null;
  title: string;
  category: string;
  tags: string[];
  description: string;
  sql_query: string;
  involved_tables: string[];
  involved_fields: string[];
  public_notes: string;
  created_by: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
  comment_count?: number;
  has_user_note?: boolean;
}

export interface CatalogCommentRecord {
  id: string;
  catalog_item_id: string;
  user_id: string;
  user_name?: string;
  comment: string;
  created_at: string;
}

export interface CatalogUserNoteRecord {
  id: string;
  catalog_item_id: string;
  user_id: string;
  private_note: string;
  updated_at: string;
}

function safeJsonParse<T>(raw: any, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
}

export function getCatalogItems(options?: {
  schemaId?: string;
  query?: string;
  category?: string;
  userId?: string;
}): CatalogItemRecord[] {
  let sql = `
    SELECT 
      c.id, c.schema_id, c.title, c.category, c.tags, c.description, c.sql_query,
      c.involved_tables, c.involved_fields, c.public_notes, c.created_by,
      c.created_at, c.updated_at,
      u.name AS created_by_name,
      (SELECT COUNT(*) FROM catalog_comments WHERE catalog_item_id = c.id) AS comment_count,
      CASE WHEN (SELECT COUNT(*) FROM catalog_user_notes WHERE catalog_item_id = c.id AND user_id = ?) > 0 THEN 1 ELSE 0 END AS has_user_note
    FROM catalog_items c
    LEFT JOIN users u ON c.created_by = u.id
    WHERE 1=1
  `;
  const params: any[] = [options?.userId || ""];

  if (options?.schemaId) {
    sql += " AND (c.schema_id = ? OR c.schema_id IS NULL)";
    params.push(options.schemaId);
  }

  if (options?.category && options.category !== "All") {
    sql += " AND c.category = ?";
    params.push(options.category);
  }

  if (options?.query && options.query.trim()) {
    const term = `%${options.query.trim().toLowerCase()}%`;
    sql += ` AND (
      LOWER(c.title) LIKE ? OR
      LOWER(c.description) LIKE ? OR
      LOWER(c.sql_query) LIKE ? OR
      LOWER(c.involved_tables) LIKE ? OR
      LOWER(c.tags) LIKE ?
    )`;
    params.push(term, term, term, term, term);
  }

  sql += " ORDER BY c.updated_at DESC";

  const rows = db.prepare(sql).all(...params) as any[];
  return rows.map((r) => ({
    ...r,
    tags: safeJsonParse(r.tags, []),
    involved_tables: safeJsonParse(r.involved_tables, []),
    involved_fields: safeJsonParse(r.involved_fields, []),
    has_user_note: Boolean(r.has_user_note),
  }));
}

export function getCatalogItemById(
  id: string,
  userId?: string
): (CatalogItemRecord & { private_note?: string; comments: CatalogCommentRecord[] }) | null {
  const row = db.prepare(`
    SELECT 
      c.id, c.schema_id, c.title, c.category, c.tags, c.description, c.sql_query,
      c.involved_tables, c.involved_fields, c.public_notes, c.created_by,
      c.created_at, c.updated_at,
      u.name AS created_by_name
    FROM catalog_items c
    LEFT JOIN users u ON c.created_by = u.id
    WHERE c.id = ?
  `).get(id) as any;

  if (!row) return null;

  let private_note = "";
  if (userId) {
    const noteRow = db.prepare("SELECT private_note FROM catalog_user_notes WHERE catalog_item_id = ? AND user_id = ?").get(id, userId) as any;
    if (noteRow) private_note = noteRow.private_note;
  }

  const commentRows = db.prepare(`
    SELECT com.id, com.catalog_item_id, com.user_id, com.comment, com.created_at, u.name AS user_name
    FROM catalog_comments com
    LEFT JOIN users u ON com.user_id = u.id
    WHERE com.catalog_item_id = ?
    ORDER BY com.created_at ASC
  `).all(id) as any[];

  return {
    ...row,
    tags: safeJsonParse(row.tags, []),
    involved_tables: safeJsonParse(row.involved_tables, []),
    involved_fields: safeJsonParse(row.involved_fields, []),
    private_note,
    comments: commentRows,
    has_user_note: Boolean(private_note.trim()),
    comment_count: commentRows.length,
  };
}

export function upsertCatalogItem(item: {
  id?: string;
  schema_id?: string | null;
  title: string;
  category: string;
  tags?: string[];
  description?: string;
  sql_query: string;
  involved_tables?: string[];
  involved_fields?: string[];
  public_notes?: string;
  created_by?: string | null;
}): CatalogItemRecord {
  const id = item.id || `cat-${crypto.randomUUID().slice(0, 8)}`;
  const tagsStr = JSON.stringify(item.tags || []);
  const tablesStr = JSON.stringify(item.involved_tables || []);
  const fieldsStr = JSON.stringify(item.involved_fields || []);
  const desc = item.description || "";
  const notes = item.public_notes || "";
  const cat = item.category || "General";
  const schemaId = item.schema_id || null;
  const createdBy = item.created_by || null;

  db.prepare(`
    INSERT INTO catalog_items (
      id, schema_id, title, category, tags, description, sql_query,
      involved_tables, involved_fields, public_notes, created_by, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET
      schema_id = excluded.schema_id,
      title = excluded.title,
      category = excluded.category,
      tags = excluded.tags,
      description = excluded.description,
      sql_query = excluded.sql_query,
      involved_tables = excluded.involved_tables,
      involved_fields = excluded.involved_fields,
      public_notes = excluded.public_notes,
      updated_at = CURRENT_TIMESTAMP
  `).run(id, schemaId, item.title, cat, tagsStr, desc, item.sql_query, tablesStr, fieldsStr, notes, createdBy);

  // Auto-sync files in background so copilot has up to date recipes
  try {
    syncCatalogToMarkdownFiles();
  } catch (err) {
    console.error("Auto sync catalog error:", err);
  }

  const result = getCatalogItemById(id);
  if (!result) throw new Error("Failed to retrieve upserted catalog item");
  return result;
}

export function deleteCatalogItem(id: string): boolean {
  const res = db.prepare("DELETE FROM catalog_items WHERE id = ?").run(id);
  try {
    syncCatalogToMarkdownFiles();
  } catch (err) {
    console.error("Auto sync after deletion error:", err);
  }
  return res.changes > 0;
}

export function getUserCatalogNote(catalogItemId: string, userId: string): string {
  const row = db.prepare("SELECT private_note FROM catalog_user_notes WHERE catalog_item_id = ? AND user_id = ?").get(catalogItemId, userId) as any;
  return row ? row.private_note : "";
}

export function upsertUserCatalogNote(catalogItemId: string, userId: string, note: string): string {
  const id = `un-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO catalog_user_notes (id, catalog_item_id, user_id, private_note, updated_at)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(catalog_item_id, user_id) DO UPDATE SET
      private_note = excluded.private_note,
      updated_at = CURRENT_TIMESTAMP
  `).run(id, catalogItemId, userId, note);
  return note;
}

export function getCatalogComments(catalogItemId: string): CatalogCommentRecord[] {
  const rows = db.prepare(`
    SELECT com.id, com.catalog_item_id, com.user_id, com.comment, com.created_at, u.name AS user_name
    FROM catalog_comments com
    LEFT JOIN users u ON com.user_id = u.id
    WHERE com.catalog_item_id = ?
    ORDER BY com.created_at ASC
  `).all(catalogItemId) as any[];
  return rows;
}

export function addCatalogComment(catalogItemId: string, userId: string, comment: string): CatalogCommentRecord {
  const id = `com-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO catalog_comments (id, catalog_item_id, user_id, comment, created_at)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(id, catalogItemId, userId, comment.trim());

  const row = db.prepare(`
    SELECT com.id, com.catalog_item_id, com.user_id, com.comment, com.created_at, u.name AS user_name
    FROM catalog_comments com
    LEFT JOIN users u ON com.user_id = u.id
    WHERE com.id = ?
  `).get(id) as any;

  return row;
}

export function syncCatalogToMarkdownFiles(customDir?: string): { synced: number; files: string[] } {
  const catalogDir = customDir || path.join(process.cwd(), "catalog");
  if (!fs.existsSync(catalogDir)) {
    fs.mkdirSync(catalogDir, { recursive: true });
  }

  // Ensure .github folder exists for copilot instructions
  const githubDir = path.join(process.cwd(), ".github");
  if (!fs.existsSync(githubDir)) {
    fs.mkdirSync(githubDir, { recursive: true });
  }

  const items = getCatalogItems();
  const writtenFiles: string[] = [];

  for (const item of items) {
    const filename = `${slugify(item.title) || item.id}.md`;
    const filePath = path.join(catalogDir, filename);

    const mdContent = `# ${item.title}

- **ID:** \`${item.id}\`
- **Category:** ${item.category}
- **Tags:** ${item.tags.length > 0 ? item.tags.join(", ") : "None"}
- **Involved Tables:** ${item.involved_tables.length > 0 ? item.involved_tables.map((t) => `\`${t}\``).join(", ") : "None"}
- **Involved Fields:** ${item.involved_fields.length > 0 ? item.involved_fields.map((f) => `\`${f}\``).join(", ") : "None"}
- **Last Updated:** ${item.updated_at}

## Objective & Description
${item.description || "No description provided."}

## SQL Query Recipe
\`\`\`sql
${item.sql_query}
\`\`\`

## Public Team Notes & Guidelines
${item.public_notes || "No notes documented yet."}

---
*Synchronized automatically from Schema Workspace Knowledge Base for Microsoft Copilot and team reference.*
`;

    fs.writeFileSync(filePath, mdContent, "utf8");
    writtenFiles.push(filename);
  }

  // Generate catalog/README.md
  const readmePath = path.join(catalogDir, "README.md");
  let readmeContent = `# Schema Query Catalog & Knowledge Base

This catalog serves as the central playbook and recipe library for querying schema databases (e.g. ServiceNow, EASA).
It is automatically synchronized from the Schema Workspace UI and indexed by Microsoft Copilot Chat (\`@workspace\`).

## Available Query Recipes

| Recipe | Category | Involved Tables | Description |
| :--- | :--- | :--- | :--- |
`;

  for (const item of items) {
    const filename = `${slugify(item.title) || item.id}.md`;
    const tables = item.involved_tables.join(", ") || "-";
    const shortDesc = (item.description || "").replace(/\r?\n/g, " ").slice(0, 100) + "...";
    readmeContent += `| [${item.title}](./${filename}) | \`${item.category}\` | ${tables} | ${shortDesc} |\n`;
  }

  readmeContent += `\n---\n*Updated automatically on ${new Date().toISOString()}*\n`;
  fs.writeFileSync(readmePath, readmeContent, "utf8");
  writtenFiles.push("README.md");

  // Generate .github/copilot-instructions.md
  const copilotInstructionsPath = path.join(githubDir, "copilot-instructions.md");
  const copilotContent = `# Microsoft Copilot Workspace Instructions

When answering user queries about database schemas, table joins, repeat status, workflow states, or reconciliation:

1. **Query Catalog Recipes**: Reference the recipes in \`catalog/*.md\`. These contain verified SQL queries, schema table mappings, and operational business rules.
2. **Schema Definitions**: Consult DBML files in \`src/schema/\` (\`EASA ERD.dbml\` and \`SNow_ERD.dbml\`) for accurate table names, column data types, foreign keys, and indexes.
3. **Repeat Status / Incident Rules**: Reference \`catalog/how-to-query-repeat-order-incident-status.md\` for rolling time window logic and state codes.
4. **Discrepancy & Reconciliation**: Refer to \`catalog/servicenow-shipped-vs-easa-project-reconciliation.md\` for correlation ID mappings between ServiceNow and fulfillment systems.
5. **System Definition Dictionary**: Column flags such as PK, FK, Required, and notes should match the Schema Workspace Data Dictionary.
`;

  fs.writeFileSync(copilotInstructionsPath, copilotContent, "utf8");
  writtenFiles.push(".github/copilot-instructions.md");

  // Clean up orphaned .md files in catalog directory
  try {
    const existingFilesInDir = fs.readdirSync(catalogDir);
    for (const f of existingFilesInDir) {
      if (f.endsWith(".md") && !writtenFiles.includes(f)) {
        try {
          fs.unlinkSync(path.join(catalogDir, f));
        } catch {}
      }
    }
  } catch {}

  return {
    synced: items.length,
    files: writtenFiles,
  };
}

export default db;
