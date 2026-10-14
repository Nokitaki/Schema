import { test } from "node:test";
import assert from "node:assert/strict";
import db, { initDb } from "./db";

test("schema_versions table supports creating, querying, and ordering versions", () => {
  initDb();

  const testSchemaId = "test-schema-versions-" + Date.now();
  db.prepare(`
    INSERT INTO schemas (id, name, source_dbml, owner_id)
    VALUES (?, ?, ?, ?)
  `).run(testSchemaId, "Test Schema", "Table users { id int [pk] }", "user-1");

  // 1. Insert version 1
  db.prepare(`
    INSERT INTO schema_versions (id, schema_id, version_number, name, description, source_dbml, is_manual)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(`v-${testSchemaId}-1`, testSchemaId, 1, "Baseline", "Initial version", "Table users { id int [pk] }");

  // 2. Insert version 2
  db.prepare(`
    INSERT INTO schema_versions (id, schema_id, version_number, name, description, source_dbml, is_manual)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `).run(`v-${testSchemaId}-2`, testSchemaId, 2, null, "Auto-saved snapshot", "Table users { id int [pk] name text }");

  // 3. Query versions ordered by version_number DESC
  const versions = db.prepare(`
    SELECT * FROM schema_versions WHERE schema_id = ? ORDER BY version_number DESC
  `).all(testSchemaId) as any[];

  assert.equal(versions.length, 2);
  assert.equal(versions[0].version_number, 2);
  assert.equal(versions[1].version_number, 1);
  assert.equal(versions[1].name, "Baseline");

  // Cleanup test schema & cascade versions
  db.prepare("DELETE FROM schemas WHERE id = ?").run(testSchemaId);
  const remaining = db.prepare("SELECT COUNT(*) as count FROM schema_versions WHERE schema_id = ?").get(testSchemaId) as { count: number };
  assert.equal(remaining.count, 0);
});
