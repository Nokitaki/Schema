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

test("schemas and schema_versions support blank/empty source_dbml", () => {
  initDb();

  const testSchemaId = "test-blank-schema-" + Date.now();
  db.prepare(`
    INSERT INTO schemas (id, name, source_dbml, owner_id)
    VALUES (?, ?, ?, ?)
  `).run(testSchemaId, "Blank Schema Test", "Table users { id int [pk] }", "user-1");

  // Update schema with blank source_dbml (empty string)
  db.prepare(`
    UPDATE schemas SET source_dbml = ? WHERE id = ?
  `).run("", testSchemaId);

  const updated = db.prepare("SELECT source_dbml FROM schemas WHERE id = ?").get(testSchemaId) as any;
  assert.equal(updated.source_dbml, "");

  // Insert a version snapshot with empty source_dbml
  db.prepare(`
    INSERT INTO schema_versions (id, schema_id, version_number, name, description, source_dbml, is_manual)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `).run(`v-${testSchemaId}-1`, testSchemaId, 1, null, "Blanked editor snapshot", "");

  const versionRow = db.prepare("SELECT source_dbml FROM schema_versions WHERE id = ?").get(`v-${testSchemaId}-1`) as any;
  assert.equal(versionRow.source_dbml, "");

  // Cleanup
  db.prepare("DELETE FROM schemas WHERE id = ?").run(testSchemaId);
});
