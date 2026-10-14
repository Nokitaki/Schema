import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import {
  getCatalogItems,
  getCatalogItemById,
  upsertCatalogItem,
  deleteCatalogItem,
  getUserCatalogNote,
  upsertUserCatalogNote,
  getCatalogComments,
  addCatalogComment,
  syncCatalogToMarkdownFiles,
} from "./db";

test("catalog: initial seeded catalog items exist and are populated", () => {
  const items = getCatalogItems();
  assert.ok(items.length >= 3, "Expected at least 3 seeded catalog items");

  const repeatItem = items.find((i) => i.id === "cat-repeat-status");
  assert.ok(repeatItem, "Expected cat-repeat-status item to exist");
  assert.equal(repeatItem?.category, "Status Mapping");
  assert.ok(repeatItem?.involved_tables.includes("incident"));
  assert.ok(repeatItem?.sql_query.includes("repeat_count"));
});

test("catalog: search filtering by keyword and category works", () => {
  const reconciliationItems = getCatalogItems({ category: "Reconciliation" });
  assert.ok(reconciliationItems.length >= 1);
  assert.ok(reconciliationItems.every((i) => i.category === "Reconciliation"));

  const searchResults = getCatalogItems({ query: "EASA" });
  assert.ok(searchResults.length >= 1);
  assert.ok(searchResults.some((i) => i.id === "cat-shipped-mismatch"));
});

test("catalog: upsert and delete catalog item lifecycle", () => {
  const testId = `test-cat-${Date.now()}`;
  const created = upsertCatalogItem({
    id: testId,
    title: "Test Recipe For Custom Audit",
    category: "Testing",
    tags: ["test", "audit"],
    description: "Recipe description for unit test",
    sql_query: "SELECT 1 FROM dual;",
    involved_tables: ["test_table"],
    involved_fields: ["test_table.id"],
    public_notes: "Test public notes",
    created_by: "user-1",
  });

  assert.equal(created.id, testId);
  assert.equal(created.title, "Test Recipe For Custom Audit");

  const fetched = getCatalogItemById(testId);
  assert.ok(fetched);
  assert.equal(fetched?.title, "Test Recipe For Custom Audit");
  assert.equal(fetched?.category, "Testing");

  // Clean up
  const deleted = deleteCatalogItem(testId);
  assert.equal(deleted, true);

  const afterDelete = getCatalogItemById(testId);
  assert.equal(afterDelete, null);
});

test("catalog: user private notes are isolated per user", () => {
  const itemId = "cat-repeat-status";
  const user1Note = "Personal notes for user 1 on repeat status - confidential";
  const user2Note = "Different note for user 2 on the same recipe";

  upsertUserCatalogNote(itemId, "user-1", user1Note);
  upsertUserCatalogNote(itemId, "user-2", user2Note);

  const fetchedUser1 = getUserCatalogNote(itemId, "user-1");
  const fetchedUser2 = getUserCatalogNote(itemId, "user-2");
  const fetchedUser3 = getUserCatalogNote(itemId, "user-3");

  assert.equal(fetchedUser1, user1Note);
  assert.equal(fetchedUser2, user2Note);
  assert.equal(fetchedUser3, ""); // user 3 has no note

  const itemDetailsUser1 = getCatalogItemById(itemId, "user-1");
  const itemDetailsUser2 = getCatalogItemById(itemId, "user-2");

  assert.equal(itemDetailsUser1?.private_note, user1Note);
  assert.equal(itemDetailsUser2?.private_note, user2Note);
});

test("catalog: comments can be posted and retrieved", () => {
  const itemId = "cat-state-transitions";
  const commentText = `Test comment at ${Date.now()}`;
  const comment = addCatalogComment(itemId, "user-1", commentText);

  assert.ok(comment.id);
  assert.equal(comment.comment, commentText);

  const allComments = getCatalogComments(itemId);
  assert.ok(allComments.some((c) => c.comment === commentText));
});

test("catalog: syncCatalogToMarkdownFiles generates valid repo markdown and copilot instructions", () => {
  const result = syncCatalogToMarkdownFiles();
  assert.ok(result.synced >= 3, "Expected at least 3 items synced");
  assert.ok(result.files.includes("README.md"));

  const readmePath = path.join(process.cwd(), "catalog", "README.md");
  assert.ok(fs.existsSync(readmePath), "catalog/README.md should exist");
  const readmeContent = fs.readFileSync(readmePath, "utf8");
  assert.ok(readmeContent.includes("Available Query Recipes"));

  const copilotPath = path.join(process.cwd(), ".github", "copilot-instructions.md");
  assert.ok(fs.existsSync(copilotPath), ".github/copilot-instructions.md should exist");
  const copilotContent = fs.readFileSync(copilotPath, "utf8");
  assert.ok(copilotContent.includes("Microsoft Copilot Workspace Instructions"));
});
