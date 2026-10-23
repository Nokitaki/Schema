import test from "node:test";
import assert from "node:assert/strict";
import db, { getUserPreferences, upsertUserPreferences } from "./db";

function createTestUser(id: string) {
  db.prepare(`
    INSERT INTO users (id, name, username, password_hash)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `).run(id, id, `user_${id}`, "hash123");
}

test("user_preferences: retrieves defaults for new user", () => {
  const testUserId = `test-user-${Date.now()}`;
  createTestUser(testUserId);
  const prefs = getUserPreferences(testUserId);
  assert.equal(prefs.user_id, testUserId);
  assert.equal(prefs.settings.relationshipNotation, "crowsfoot");
  assert.equal(prefs.settings.tableDisplayMode, "all");
  assert.deepEqual(prefs.table_colors, {});
});

test("user_preferences: saves settings and table colors per user independently", () => {
  const userA = `user-a-${Date.now()}`;
  const userB = `user-b-${Date.now()}`;
  createTestUser(userA);
  createTestUser(userB);

  // User A sets Classic notation and a custom color for ACCOUNTS
  upsertUserPreferences(userA, {
    settings: { relationshipNotation: "numeric", tableDisplayMode: "keys" },
    table_colors: { "schema-easa": { ACCOUNTS: "#9333EA" } },
  });

  // User B sets Crow's foot and a different color for ACCOUNTS
  upsertUserPreferences(userB, {
    settings: { relationshipNotation: "crowsfoot", tableDisplayMode: "headers" },
    table_colors: { "schema-easa": { ACCOUNTS: "#16A34A" } },
  });

  const prefsA = getUserPreferences(userA);
  const prefsB = getUserPreferences(userB);

  // Assert User A's settings & colors
  assert.equal(prefsA.settings.relationshipNotation, "numeric");
  assert.equal(prefsA.settings.tableDisplayMode, "keys");
  assert.equal(prefsA.table_colors["schema-easa"]["ACCOUNTS"], "#9333EA");

  // Assert User B's settings & colors are isolated
  assert.equal(prefsB.settings.relationshipNotation, "crowsfoot");
  assert.equal(prefsB.settings.tableDisplayMode, "headers");
  assert.equal(prefsB.table_colors["schema-easa"]["ACCOUNTS"], "#16A34A");
});

test("user_preferences: resetting a color clears it from SQLite table_colors", () => {
  const userC = `user-c-${Date.now()}`;
  createTestUser(userC);

  // Set color
  upsertUserPreferences(userC, {
    table_colors: { "schema-snow": { incident: "#EA580C" } },
  });

  let prefs = getUserPreferences(userC);
  assert.equal(prefs.table_colors["schema-snow"]["incident"], "#EA580C");

  // Reset/clear color by passing empty string
  upsertUserPreferences(userC, {
    table_colors: { "schema-snow": { incident: "" } },
  });

  prefs = getUserPreferences(userC);
  assert.equal(prefs.table_colors["schema-snow"]?.["incident"], undefined);
});

test("user_preferences: stores and isolates layout_positions per user for canonical source-of-truth schema", () => {
  const userX = `user-x-${Date.now()}`;
  const userY = `user-y-${Date.now()}`;
  createTestUser(userX);
  createTestUser(userY);

  const initialCanonical = db.prepare("SELECT layout_positions FROM schemas WHERE id = ?").get("schema-easa") as any;

  // User X arranges layout
  upsertUserPreferences(userX, {
    layout_positions: {
      "schema-easa": {
        USERS: { x: 120, y: 240 },
        ACCOUNTS: { x: 500, y: 240 },
      },
    },
  });

  // User Y arranges layout differently
  upsertUserPreferences(userY, {
    layout_positions: {
      "schema-easa": {
        USERS: { x: 900, y: 100 },
        ACCOUNTS: { x: 900, y: 600 },
      },
    },
  });

  const prefsX = getUserPreferences(userX);
  const prefsY = getUserPreferences(userY);

  // Assert User X has their customized coordinates
  assert.deepEqual(prefsX.layout_positions["schema-easa"]["USERS"], { x: 120, y: 240 });
  assert.deepEqual(prefsX.layout_positions["schema-easa"]["ACCOUNTS"], { x: 500, y: 240 });

  // Assert User Y has their separate customized coordinates
  assert.deepEqual(prefsY.layout_positions["schema-easa"]["USERS"], { x: 900, y: 100 });
  assert.deepEqual(prefsY.layout_positions["schema-easa"]["ACCOUNTS"], { x: 900, y: 600 });

  // Assert canonical schema in `schemas` table was unchanged
  const afterCanonical = db.prepare("SELECT layout_positions FROM schemas WHERE id = ?").get("schema-easa") as any;
  assert.equal(initialCanonical?.layout_positions, afterCanonical?.layout_positions);
});

test("user_preferences: restoring layout positions after undo persists original positions", () => {
  const user = `user-undo-${Date.now()}`;
  createTestUser(user);

  const initialCustomPositions = {
    CUSTOM_TABLE_1: { x: 150, y: 350 },
    CUSTOM_TABLE_2: { x: 420, y: 680 },
  };

  // User sets custom table positions
  upsertUserPreferences(user, {
    layout_positions: {
      "schema-easa": initialCustomPositions,
    },
  });

  // User hits auto-layout
  const autoLayoutPositions = {
    CUSTOM_TABLE_1: { x: 0, y: 0 },
    CUSTOM_TABLE_2: { x: 300, y: 0 },
  };
  upsertUserPreferences(user, {
    layout_positions: {
      "schema-easa": autoLayoutPositions,
    },
  });
  assert.deepEqual(getUserPreferences(user).layout_positions["schema-easa"]["CUSTOM_TABLE_1"], { x: 0, y: 0 });

  // User triggers Undo -> restores initialCustomPositions
  upsertUserPreferences(user, {
    layout_positions: {
      "schema-easa": initialCustomPositions,
    },
  });

  const restoredPrefs = getUserPreferences(user);
  assert.deepEqual(restoredPrefs.layout_positions["schema-easa"]["CUSTOM_TABLE_1"], { x: 150, y: 350 });
  assert.deepEqual(restoredPrefs.layout_positions["schema-easa"]["CUSTOM_TABLE_2"], { x: 420, y: 680 });
});

test("user_preferences: persists remarksTableWidth and supports undo/redo state restoration", () => {
  const user = `user-width-${Date.now()}`;
  createTestUser(user);

  // Default width when remarks column is active
  const initialPrefs = getUserPreferences(user);
  assert.equal(initialPrefs.settings.remarksTableWidth, 490);
  assert.equal(initialPrefs.settings.remarksColumnWidth, 200);

  // Expand table width to 590px / remarksColumnWidth to 280px
  upsertUserPreferences(user, {
    settings: { showRemarksColumn: true, remarksTableWidth: 590, remarksColumnWidth: 280 },
  });
  let updatedPrefs = getUserPreferences(user);
  assert.equal(updatedPrefs.settings.showRemarksColumn, true);
  assert.equal(updatedPrefs.settings.remarksTableWidth, 590);
  assert.equal(updatedPrefs.settings.remarksColumnWidth, 280);

  // Expand remarks column width to 350px
  upsertUserPreferences(user, {
    settings: { remarksColumnWidth: 350 },
  });
  updatedPrefs = getUserPreferences(user);
  assert.equal(updatedPrefs.settings.remarksColumnWidth, 350);

  // Undo back to 280px
  upsertUserPreferences(user, {
    settings: { remarksColumnWidth: 280 },
  });
  let undoPrefs = getUserPreferences(user);
  assert.equal(undoPrefs.settings.remarksColumnWidth, 280);

  // Redo back to 350px
  upsertUserPreferences(user, {
    settings: { remarksColumnWidth: 350 },
  });
  let redoPrefs = getUserPreferences(user);
  assert.equal(redoPrefs.settings.remarksColumnWidth, 350);
});

test("user_preferences: persists per-table tableRemarksWidths independently", () => {
  const user = `user-table-widths-${Date.now()}`;
  createTestUser(user);

  // Initial tableRemarksWidths is empty
  const initialPrefs = getUserPreferences(user);
  assert.deepEqual(initialPrefs.settings.tableRemarksWidths, {});

  // Resize Table A to 320px
  upsertUserPreferences(user, {
    settings: {
      tableRemarksWidths: { "public::USERS": 320 },
    },
  });
  let prefs = getUserPreferences(user);
  assert.equal(prefs.settings.tableRemarksWidths["public::USERS"], 320);
  assert.equal(prefs.settings.tableRemarksWidths["public::ORDERS"], undefined);

  // Resize Table B to 450px while keeping Table A at 320px
  upsertUserPreferences(user, {
    settings: {
      tableRemarksWidths: { ...prefs.settings.tableRemarksWidths, "public::ORDERS": 450 },
    },
  });
  prefs = getUserPreferences(user);
  assert.equal(prefs.settings.tableRemarksWidths["public::USERS"], 320);
  assert.equal(prefs.settings.tableRemarksWidths["public::ORDERS"], 450);

  // Undo Table A back to 200px without affecting Table B
  upsertUserPreferences(user, {
    settings: {
      tableRemarksWidths: { ...prefs.settings.tableRemarksWidths, "public::USERS": 200 },
    },
  });
  prefs = getUserPreferences(user);
  assert.equal(prefs.settings.tableRemarksWidths["public::USERS"], 200);
  assert.equal(prefs.settings.tableRemarksWidths["public::ORDERS"], 450);
});



