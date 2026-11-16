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

test("layoutSchema with showRemarksColumn handles multi-line remarks without overlapping", () => {
  const schema = parseDbml(`
Table users {
  id int [pk, note: 'Primary unique key identifier for the user record']
  email varchar [note: 'Contact email address which must be valid RFC compliant and verified']
  description text [note: 'A very long detailed remark text that will wrap across several lines when rendered inside the remarks column in the diagram card']
}
Table profiles {
  id int [pk]
  user_id int [note: 'Foreign key reference pointing directly to the users table']
}
Table logs {
  id int [pk]
  user_id int [note: 'Foreign key to users table with detailed audit tracking history']
}
Ref: profiles.user_id > users.id
Ref: logs.user_id > users.id
`);

  const remarks = {
    "users.description": "This is an injected custom remark from the catalog API that is extraordinarily long and describes in full detail the business rules, validation constraints, and workflow lifecycle for user records.",
  };

  const positions = layoutSchema(
    schema,
    true,
    {},
    {},
    true, // showRemarksColumn
    240,  // remarksColumnWidth
    { [tableId("public", "users")]: 320 }, // tableRemarksWidths
    "all",
    remarks
  );

  assert.equal(Object.keys(positions).length, 3);
  for (const pos of Object.values(positions)) {
    assert.ok(Number.isFinite(pos.x));
    assert.ok(Number.isFinite(pos.y));
  }

  // Dependent tables (profiles and logs) are both connected to users.id
  const profPos = positions[tableId("public", "profiles")];
  const logsPos = positions[tableId("public", "logs")];
  const usersPos = positions[tableId("public", "users")];

  // Users is parent (on left in rankdir LR), profiles and logs are children (on right)
  assert.ok(usersPos.x < profPos.x);
  assert.ok(usersPos.x < logsPos.x);

  // Profiles and logs are in the same rank and must have adequate vertical clearance
  const verticalDistance = Math.abs(profPos.y - logsPos.y);
  assert.ok(verticalDistance >= 80, `Expected vertical clearance between siblings >= 80, got ${verticalDistance}`);
});

test("calculateAutoRemarksWidth and calculateTableBaseWidth dynamically size columns", () => {
  const {
    calculateAutoRemarksWidth,
    calculateTableBaseWidth,
    resolveRemarksColumnWidth,
    EMPTY_REMARKS_COL_WIDTH,
    MIN_EDITING_REMARKS_COL_WIDTH,
    TABLE_WIDTH,
  } = require("./schema");
  assert.equal(MIN_EDITING_REMARKS_COL_WIDTH, 200);

  const schema = parseDbml(`
Table no_notes_table {
  id int [pk]
  name varchar
  status varchar
}
Table manager_table {
  DIS_PROJECT_LEAD_ID varchar [note: 'Project Manager']
  DIS_DESIGN_LEAD_ID varchar [note: 'GDC Manager']
  DIS_OPERATIONS_OWNER_ID varchar [note: 'Planner']
  DIS_REGIONAL_MANAGER_ID varchar [note: 'Sales']
}
Table long_notes_table {
  id int [pk]
  description text [note: 'An extraordinarily long and detailed architectural note that definitely exceeds the maximum automatic column width boundary of 360 pixels']
}
`);

  const noNotesTable = schema.tables.find((t) => t.name === "no_notes_table")!;
  const managerTable = schema.tables.find((t) => t.name === "manager_table")!;
  const longNotesTable = schema.tables.find((t) => t.name === "long_notes_table")!;

  // 1. Tables without notes default to compact width (75px - "just not too wide")
  const noNotesWidth = calculateAutoRemarksWidth(noNotesTable);
  assert.equal(noNotesWidth, EMPTY_REMARKS_COL_WIDTH);
  assert.equal(noNotesWidth, 75);

  // 2. Tables with notes size according to longest note text ("Project Manager" = 15 chars -> ~114px)
  const managerNotesWidth = calculateAutoRemarksWidth(managerTable);
  assert.ok(managerNotesWidth >= 110 && managerNotesWidth <= 125);

  // 3. Very long notes dynamically stretch up to MAX_REMARKS_COL_WIDTH (800px)
  const longNotesWidth = calculateAutoRemarksWidth(longNotesTable);
  assert.ok(longNotesWidth > 340 && longNotesWidth <= 800);
  assert.equal(longNotesWidth, 776);

  // 4. Injected custom remarks from catalog override field.note and size accordingly
  const injectedWidth = calculateAutoRemarksWidth(noNotesTable, {
    "no_notes_table.status": "Very long injected custom catalog remark description",
  });
  assert.ok(injectedWidth > 150);

  // 5. Dynamic base table width expands for long field names (e.g. DIS_PROJECT_LEAD_ID)
  const baseNoNotes = calculateTableBaseWidth(noNotesTable);
  assert.equal(baseNoNotes, TABLE_WIDTH); // Short names stay standard 284px

  const baseManager = calculateTableBaseWidth(managerTable, undefined, false);
  assert.ok(baseManager > 284, `Expected baseManager > 284, got ${baseManager}`);
  assert.ok(baseManager <= 380, `Expected baseManager <= 380, got ${baseManager}`);

  // 6. Manual user resize overrides automatic calculation for tables with notes
  const manualSettings = {
    tableRemarksWidths: {
      [managerTable.id]: 222,
    },
  };
  const resolvedManual = resolveRemarksColumnWidth(managerTable.id, manualSettings, managerTable);
  assert.equal(resolvedManual, 222);

  const resolvedAuto = resolveRemarksColumnWidth(managerTable.id, {}, managerTable);
  assert.equal(resolvedAuto, managerNotesWidth);

  // 7. Stale manual widths for empty tables are ignored and return compact 75px
  const resolvedEmptyStale = resolveRemarksColumnWidth(
    noNotesTable.id,
    { tableRemarksWidths: { [noNotesTable.id]: 280 } },
    noNotesTable
  );
  assert.equal(resolvedEmptyStale, 75);
});



