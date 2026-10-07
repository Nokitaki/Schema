import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDbml, parseError, tableId } from "./parse-dbml";
import { SAMPLE_SOURCE } from "./sample";
import { layoutSchema } from "./layout";
import { decodeWorkspace } from "./storage";

test("sample preserves all tables, references, colors, notes, and parameterized types", () => {
  const schema = parseDbml(SAMPLE_SOURCE);
  assert.equal(schema.tables.length, 6);
  assert.equal(schema.relations.length, 5);
  const customers = schema.tables.find((table) => table.name === "customers")!;
  assert.equal(customers.color, "#b9ddd1");
  assert.match(customers.note, /people behind every order/);
  assert.equal(customers.fields[0].primaryKey, true);
  assert.equal(customers.fields[0].notNull, true);
  assert.match(customers.fields[0].note, /permanent/);
  assert.equal(customers.fields.find((field) => field.name === "email")?.type, "varchar(255)");
  assert.equal(customers.fields.find((field) => field.name === "created_at")?.defaultValue, "now()");
  for (const relation of schema.relations) {
    for (const endpoint of [relation.source, relation.target]) {
      const table = schema.tables.find((table) => table.id === endpoint.tableId);
      assert.ok(table);
      assert.ok(endpoint.fieldNames.every((name) => table.fields.some((field) => field.name === name)));
    }
  }
});

test("aliases, qualified names, composite keys, and self references resolve correctly", () => {
  const schema = parseDbml(`
Table auth.users as U [headercolor: #123] {
  tenant_id integer
  id integer
  manager_id integer
  Note: '''Multi-line
table note'''
  indexes {
    (tenant_id, id) [pk]
  }
}
Table audit.events {
  tenant_id integer
  user_id integer
}
Ref: audit.events.(tenant_id, user_id) > U.(tenant_id, id)
Ref: U.manager_id > U.id
`);
  const users = schema.tables.find((table) => table.name === "users")!;
  assert.equal(users.id, tableId("auth", "users"));
  assert.ok(users.fields[0].primaryKey && users.fields[1].primaryKey);
  assert.match(users.note, /Multi-line\ntable note/);
  assert.equal(schema.relations[0].target.tableId, users.id);
  assert.equal(schema.relations[0].target.fieldNames.length, 2);
  assert.equal(schema.relations[1].source.tableId, schema.relations[1].target.tableId);
  const positions = layoutSchema(schema);
  assert.ok(Object.values(positions).every((position) => Number.isFinite(position.x) && Number.isFinite(position.y)));
});

test("quoted names are unambiguous and relationship cardinalities are retained", () => {
  const schema = parseDbml(`Table "a.b" {\n id int [pk]\n}\nTable a.b {\n id int [pk]\n}\nRef: "a.b".id - a.b.id`);
  assert.equal(new Set(schema.tables.map((table) => table.id)).size, 2);
  assert.equal(schema.relations[0].source.cardinality, "1");
  assert.equal(schema.relations[0].target.cardinality, "1");
});

test("empty source is valid and syntax errors expose a useful location", () => {
  assert.deepEqual(parseDbml(""), { tables: [], relations: [] });
  assert.throws(() => parseDbml("Table broken {\n id\n}"), (error) => {
    const result = parseError(error);
    assert.ok(result.message.length > 0);
    assert.equal(typeof result.line, "number");
    return true;
  });
});

test("workspace restoration validates values and retains invalid drafts separately", () => {
  const saved = decodeWorkspace(JSON.stringify({ version: 1, name: "draft.dbml", source: "invalid draft", appliedSource: SAMPLE_SOURCE, positions: { valid: { x: 42, y: 12 }, broken: { x: "oops", y: 1 } }, settings: { jumpZoom: 999, visibilityZoom: -5, showNotes: false } }));
  assert.equal(saved.source, "invalid draft");
  assert.equal(saved.appliedSource, SAMPLE_SOURCE);
  assert.equal(saved.settings.jumpZoom, 200);
  assert.equal(saved.settings.visibilityZoom, 15);
  assert.equal(saved.settings.showNotes, false);
  assert.equal(saved.settings.showMinimap, true);
  assert.deepEqual(saved.positions, { valid: { x: 42, y: 12 } });
});

test("updateTableHeaderColor replaces or adds headercolor in DBML source", () => {
  const { updateTableHeaderColor } = require("./parse-dbml");
  const s1 = "Table customers [headercolor: #b9ddd1] {\n  id uuid\n}";
  const res1 = updateTableHeaderColor(s1, "customers", "#ff5500");
  assert.match(res1, /headercolor: #ff5500/);

  const s2 = "Table orders {\n  id uuid\n}";
  const res2 = updateTableHeaderColor(s2, "orders", "#334455");
  assert.match(res2, /Table orders \[headercolor: #334455\] \{/);

  const s3 = "Table users [note: 'auth'] {\n  id int\n}";
  const res3 = updateTableHeaderColor(s3, "users", "#112233");
  assert.match(res3, /\[note: 'auth', headercolor: #112233\]/);
});
