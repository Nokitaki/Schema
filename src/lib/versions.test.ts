import { test } from "node:test";
import assert from "node:assert/strict";
import db, { initDb } from "./db";
import { STARTER_SOURCE, BLANK_SOURCE } from "./sample";
import { parseDbml } from "./parse-dbml";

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

test("pull_requests table allows null approver_id and supports proposal and sync PRs", () => {
  initDb();

  // 1. Verify PRAGMA table_info confirms approver_id has notnull === 0
  const cols = db.prepare("PRAGMA table_info(pull_requests)").all() as any[];
  const approverCol = cols.find((c) => c.name === "approver_id");
  assert.ok(approverCol, "approver_id column should exist");
  assert.equal(approverCol.notnull, 0, "approver_id column must be nullable (notnull: 0)");

  const testSchemaA = "test-pr-schema-a-" + Date.now();
  const testSchemaB = "test-pr-schema-b-" + Date.now();
  db.prepare(`
    INSERT INTO schemas (id, name, source_dbml, owner_id)
    VALUES (?, ?, ?, ?)
  `).run(testSchemaA, "Source Schema", "Table users { id int }", "user-1");
  db.prepare(`
    INSERT INTO schemas (id, name, source_dbml, owner_id)
    VALUES (?, ?, ?, ?)
  `).run(testSchemaB, "Target Schema", "Table users { id int }", "user-1");

  // 2. PR with an approver (standard proposal)
  const prWithApproverId = `test-pr-app-${Date.now()}`;
  db.prepare(`
    INSERT INTO pull_requests (id, title, description, source_schema_id, target_schema_id, creator_id, approver_id, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(prWithApproverId, "Propose change with approver", "Test desc", testSchemaA, testSchemaB, "user-1", "user-2", "open");

  const rowWithApp = db.prepare("SELECT * FROM pull_requests WHERE id = ?").get(prWithApproverId) as any;
  assert.equal(rowWithApp.approver_id, "user-2");
  assert.equal(rowWithApp.status, "open");

  // 3. PR with null approver (upstream self-sync)
  const prWithNullApproverId = `test-pr-null-${Date.now()}`;
  db.prepare(`
    INSERT INTO pull_requests (id, title, description, source_schema_id, target_schema_id, creator_id, approver_id, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(prWithNullApproverId, "Sync upstream without approver", "Self sync", testSchemaA, testSchemaB, "user-1", null, "approved");

  const rowWithNull = db.prepare("SELECT * FROM pull_requests WHERE id = ?").get(prWithNullApproverId) as any;
  assert.equal(rowWithNull.approver_id, null);
  assert.equal(rowWithNull.status, "approved");

  // Cleanup
  db.prepare("DELETE FROM pull_requests WHERE id IN (?, ?)").run(prWithApproverId, prWithNullApproverId);
  db.prepare("DELETE FROM schemas WHERE id IN (?, ?)").run(testSchemaA, testSchemaB);
});

test("private local schemas are isolated to their owner and distinct from forks", () => {
  initDb();

  // Verify STARTER_SOURCE and BLANK_SOURCE parse cleanly
  const starterParsed = parseDbml(STARTER_SOURCE);
  assert.equal(starterParsed.tables.length, 1);
  assert.equal(starterParsed.tables[0].name, "items");

  const blankParsed = parseDbml(BLANK_SOURCE);
  assert.equal(blankParsed.tables.length, 0);

  const localSchemaId = `schema-local-test-${Date.now()}`;
  db.prepare(`
    INSERT INTO schemas (
      id, name, description, source_dbml, visibility, is_source_of_truth, forked_from_id, owner_id
    ) VALUES (?, ?, ?, ?, 'private', 0, NULL, ?)
  `).run(localSchemaId, "My Secret Local Schema", "Private schema", STARTER_SOURCE, "user-2");

  const query = "SELECT id, name, visibility, is_source_of_truth, forked_from_id, owner_id FROM schemas WHERE visibility = 'public' OR owner_id = ?";

  // Owner (user-2) can see their private local schema
  const user2Schemas = db.prepare(query).all("user-2") as any[];
  const foundForOwner = user2Schemas.find((s) => s.id === localSchemaId);
  assert.ok(foundForOwner, "Owner should see their private local schema");
  assert.equal(foundForOwner.visibility, "private");
  assert.equal(foundForOwner.is_source_of_truth, 0);
  assert.equal(foundForOwner.forked_from_id, null);

  // Other user (user-1, even admin) does not receive user-2's private local schema in list query
  const user1Schemas = db.prepare(query).all("user-1") as any[];
  const foundForOther = user1Schemas.find((s) => s.id === localSchemaId);
  assert.equal(foundForOther, undefined, "Non-owner should not see another user's private local schema");

  // Cleanup
  db.prepare("DELETE FROM schemas WHERE id = ?").run(localSchemaId);
});


