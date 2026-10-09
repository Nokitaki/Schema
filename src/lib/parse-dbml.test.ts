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
  const saved = decodeWorkspace(JSON.stringify({ version: 1, name: "draft.dbml", source: "invalid draft", appliedSource: SAMPLE_SOURCE, positions: { valid: { x: 42, y: 12 }, broken: { x: "oops", y: 1 } }, settings: { jumpZoom: 999, visibilityZoom: -5, showNotes: false, showDetails: false, tableDisplayMode: "keys", hideUnlinked: true, pinnedTables: { "public::users": true } } }));
  assert.equal(saved.source, "invalid draft");
  assert.equal(saved.appliedSource, SAMPLE_SOURCE);
  assert.equal(saved.settings.jumpZoom, 200);
  assert.equal(saved.settings.visibilityZoom, 15);
  assert.equal(saved.settings.showNotes, false);
  assert.equal(saved.settings.showMinimap, true);
  assert.equal(saved.settings.showDetails, false);
  assert.equal(saved.settings.tableDisplayMode, "keys");
  assert.equal(saved.settings.hideUnlinked, true);
  assert.deepEqual(saved.settings.pinnedTables, { "public::users": true });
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

test("getFieldForeignKeys accurately identifies foreign keys and referenced targets", () => {
  const { getFieldForeignKeys, isFieldForeignKey } = require("./schema");
  const schema = parseDbml(SAMPLE_SOURCE);

  const orders = schema.tables.find((t) => t.name === "orders")!;
  const customers = schema.tables.find((t) => t.name === "customers")!;

  // orders.customer_id is a foreign key referencing customers.id
  const customerIdFks = getFieldForeignKeys(schema, orders.id, "customer_id");
  assert.equal(customerIdFks.length, 1);
  assert.equal(customerIdFks[0].targetTableId, customers.id);
  assert.equal(customerIdFks[0].targetFieldName, "id");
  assert.equal(isFieldForeignKey(schema, orders.id, "customer_id"), true);

  // customers.id is a primary key, NOT a foreign key
  const customersIdFks = getFieldForeignKeys(schema, customers.id, "id");
  assert.equal(customersIdFks.length, 0);
  assert.equal(isFieldForeignKey(schema, customers.id, "id"), false);

  // 1-to-1 relationship resolution
  const oneToOneSchema = parseDbml(`
Table users {
  id int [pk]
}
Table profiles {
  user_id int [unique, ref: - users.id]
}
`);
  const profiles = oneToOneSchema.tables.find((t) => t.name === "profiles")!;
  const users = oneToOneSchema.tables.find((t) => t.name === "users")!;

  const profileUserIdFks = getFieldForeignKeys(oneToOneSchema, profiles.id, "user_id");
  assert.equal(profileUserIdFks.length, 1);
  assert.equal(profileUserIdFks[0].targetTableId, users.id);
  assert.equal(profileUserIdFks[0].targetFieldName, "id");

  const usersIdFks = getFieldForeignKeys(oneToOneSchema, users.id, "id");
  assert.equal(usersIdFks.length, 0);
});

test("getLinkedTableIds and tableDisplayMode work properly", () => {
  const { getLinkedTableIds, tableHeight } = require("./schema");
  const schema = parseDbml(`
Table orders {
  id uuid [pk]
  customer_id uuid [ref: > customers.id]
  note text
}
Table customers {
  id uuid [pk]
}
Table standalone {
  id int
}
`);
  const linked = getLinkedTableIds(schema.relations);
  assert.equal(linked.size, 2);
  assert.ok(linked.has(schema.tables.find(t => t.name === "orders")!.id));
  assert.ok(linked.has(schema.tables.find(t => t.name === "customers")!.id));
  assert.ok(!linked.has(schema.tables.find(t => t.name === "standalone")!.id));

  const orders = schema.tables.find(t => t.name === "orders")!;
  assert.equal(tableHeight(orders, true, "headers"), 62);
  assert.ok(tableHeight(orders, true, "keys", ["customer_id"]) < tableHeight(orders, true, "all"));

  const { getTableVisibleFields } = require("./schema");
  assert.equal(getTableVisibleFields(orders, "headers").length, 0);
  assert.equal(getTableVisibleFields(orders, "all").length, 3);
  const keyOnlyFields = getTableVisibleFields(orders, "keys", ["customer_id"]);
  assert.equal(keyOnlyFields.length, 2);
  assert.equal(keyOnlyFields[0].name, "id");
  assert.equal(keyOnlyFields[1].name, "customer_id");
});

test("addFieldToTable and updateFieldInTable handle relationships properly", () => {
  const { addFieldToTable, updateFieldInTable } = require("./dbml-fields");
  const baseSource = `
Table customers {
  id int [pk]
  name varchar
}

Table orders {
  id int [pk]
  total decimal
}
`;

  // 1. Add field with relationship
  const withFk = addFieldToTable(baseSource, "orders", {
    name: "customer_id",
    type: "int",
    relationship: {
      type: ">",
      targetTable: "customers",
      targetField: "id",
    },
  });

  const parsedWithFk = parseDbml(withFk);
  assert.equal(parsedWithFk.relations.length, 1);
  const { getFieldForeignKeys } = require("./schema");
  const fks = getFieldForeignKeys(parsedWithFk, tableId("public", "orders"), "customer_id");
  assert.equal(fks.length, 1);
  assert.equal(fks[0].targetTableName, "customers");
  assert.equal(fks[0].targetFieldName, "id");

  // 2. Update field relationship to 1:1
  const updatedRel = updateFieldInTable(withFk, "orders", "customer_id", {
    name: "customer_id",
    type: "int",
    relationship: {
      type: "-",
      targetTable: "customers",
      targetField: "id",
    },
  });
  const parsedUpdatedRel = parseDbml(updatedRel);
  assert.equal(parsedUpdatedRel.relations.length, 1);
  assert.equal(parsedUpdatedRel.relations[0].source.cardinality, "1");
  assert.equal(parsedUpdatedRel.relations[0].target.cardinality, "1");

  // 3. Clear relationship
  const clearedRel = updateFieldInTable(updatedRel, "orders", "customer_id", {
    name: "customer_id",
    type: "int",
    relationship: null,
  });
  const parsedCleared = parseDbml(clearedRel);
  assert.equal(parsedCleared.relations.length, 0);

  // 4. Add many-to-many relationship (<>) and test optional vs mandatory
  const withManyOptional = addFieldToTable(baseSource, "orders", {
    name: "tag_id",
    type: "int",
    notNull: false,
    relationship: {
      type: "<>",
      targetTable: "customers",
      targetField: "id",
    },
  });
  // 5. Test specific field-level modality with targetOptional
  const withTargetOpt = addFieldToTable(baseSource, "orders", {
    name: "customer_id",
    type: "int",
    notNull: true,
    relationship: {
      type: ">",
      targetTable: "customers",
      targetField: "name",
      targetOptional: true,
    },
  });
  const parsedTargetOpt = parseDbml(withTargetOpt);
  assert.equal(parsedTargetOpt.relations.length, 1);
  const custNameField = parsedTargetOpt.tables.find(t => t.name === "customers")?.fields.find(f => f.name === "name");
  assert.equal(custNameField?.notNull, false);
});


