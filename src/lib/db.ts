import { DatabaseSync } from "node:sqlite";
import fs from "fs";
import path from "path";

// Initialize the database connection
const dbPath = path.join(process.cwd(), ".data", "schema.db");
const db = new DatabaseSync(dbPath);

export function initDb() {
  // Create tables if they don't exist
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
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

  // Seed Users
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (userCount.count === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (id, name, username, password_hash, role)
      VALUES (?, ?, ?, ?, ?)
    `);
    
    // In a real app, hash this password with bcrypt/argon2
    const defaultPasswordHash = "password123"; 

    for (let i = 1; i <= 7; i++) {
      insertUser.run(
        `user-${i}`,
        `User ${i}`,
        `user${i}`,
        defaultPasswordHash,
        'admin'
      );
    }
  }

  // Seed Canonical Schemas
  const schemaCount = db.prepare('SELECT COUNT(*) as count FROM schemas').get() as { count: number };
  if (schemaCount.count === 0) {
    const insertSchema = db.prepare(`
      INSERT INTO schemas (id, name, description, source_dbml, visibility, is_source_of_truth, owner_id)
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
}

export default db;
