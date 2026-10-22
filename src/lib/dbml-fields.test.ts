import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addFieldToTable,
  updateFieldInTable,
  deleteFieldFromTable,
  addTableToSchema,
  deleteTableFromSchema,
  deleteRelationshipFromSchema,
  reconnectRelationshipInSchema,
} from "./dbml-fields";
import { parseDbml } from "./parse-dbml";
import { SAMPLE_SOURCE } from "./sample";

test("addFieldToTable adds a new field and preserves DBML validity", () => {
  const updated = addFieldToTable(SAMPLE_SOURCE, "customers", {
    name: "phone_number",
    type: "varchar(30)",
    notNull: true,
    unique: true,
    note: "Customer contact number",
  });

  const schema = parseDbml(updated);
  const customers = schema.tables.find((t) => t.name === "customers")!;
  assert.ok(customers);
  const phone = customers.fields.find((f) => f.name === "phone_number");
  assert.ok(phone);
  assert.equal(phone.type, "varchar(30)");
  assert.equal(phone.notNull, true);
  assert.equal(phone.unique, true);
  assert.equal(phone.note, "Customer contact number");
});

test("updateFieldInTable updates field type and settings", () => {
  const updated = updateFieldInTable(SAMPLE_SOURCE, "customers", "email", {
    name: "email",
    type: "varchar(320)",
    notNull: true,
    unique: true,
    note: "Updated email limit",
  });

  const schema = parseDbml(updated);
  const customers = schema.tables.find((t) => t.name === "customers")!;
  const email = customers.fields.find((f) => f.name === "email");
  assert.ok(email);
  assert.equal(email.type, "varchar(320)");
  assert.equal(email.note, "Updated email limit");
});

test("updateFieldInTable renames field and preserves relationships", () => {
  const updated = updateFieldInTable(SAMPLE_SOURCE, "customers", "id", {
    name: "customer_uuid",
    type: "uuid",
    primaryKey: true,
    note: "Renamed primary key",
  });

  const schema = parseDbml(updated);
  const customers = schema.tables.find((t) => t.name === "customers")!;
  const idField = customers.fields.find((f) => f.name === "customer_uuid");
  assert.ok(idField);
  assert.equal(idField.primaryKey, true);

  // Check that references to customers.id were updated to customers.customer_uuid
  const orders = schema.tables.find((t) => t.name === "orders")!;
  assert.ok(orders);
  const relation = schema.relations.find((r) => r.source.fieldNames.includes("customer_id") || r.target.fieldNames.includes("customer_id"));
  assert.ok(relation);
  const otherEndpoint = relation.source.fieldNames.includes("customer_id") ? relation.target : relation.source;
  assert.ok(otherEndpoint.fieldNames.includes("customer_uuid"));
});

test("deleteFieldFromTable removes field and cleans references", () => {
  const updated = deleteFieldFromTable(SAMPLE_SOURCE, "customers", "id");
  const schema = parseDbml(updated);
  const customers = schema.tables.find((t) => t.name === "customers")!;
  assert.ok(!customers.fields.some((f) => f.name === "id"));

  // Check that references pointing to customers.id were safely cleaned up
  assert.ok(!schema.relations.some((r) => r.target.fieldNames.includes("id") && r.target.tableId.includes("customers")));
});

test("addTableToSchema adds a new table with fields and color", () => {
  const updated = addTableToSchema(SAMPLE_SOURCE, {
    name: "invoices",
    color: "#2b4c7e",
    note: "Customer invoice records",
    fields: [
      { name: "id", type: "integer", primaryKey: true, increment: true },
      { name: "customer_id", type: "integer", notNull: true },
      { name: "total_amount", type: "decimal(10,2)", notNull: true, defaultValue: "0.00" },
    ],
  });

  const schema = parseDbml(updated);
  const invoices = schema.tables.find((t) => t.name === "invoices");
  assert.ok(invoices);
  assert.equal(invoices.fields.length, 3);
  assert.equal(invoices.color, "#2b4c7e");
  assert.equal(invoices.note, "Customer invoice records");
});

test("deleteTableFromSchema removes table and clean references", () => {
  const updated = deleteTableFromSchema(SAMPLE_SOURCE, "orders");
  const schema = parseDbml(updated);
  assert.ok(!schema.tables.some((t) => t.name === "orders"));
  // Relations to orders should be gone
  assert.ok(!schema.relations.some((r) => r.source.tableId.includes("orders") || r.target.tableId.includes("orders")));
});

test("deleteTableFromSchema handles tables with headercolor, notes and inline refs", () => {
  const sampleWithHeaderColor = `
Table users [headercolor: #3b82f6, note: 'User accounts'] {
  id integer [pk]
  name varchar
}

Table posts [headercolor: #10b981] {
  id integer [pk]
  user_id integer [ref: > users.id]
  title varchar
}

Ref: posts.id > users.id
`;
  const updated = deleteTableFromSchema(sampleWithHeaderColor, "users");
  const schema = parseDbml(updated);
  assert.equal(schema.tables.length, 1);
  assert.equal(schema.tables[0].name, "posts");
  assert.equal(schema.relations.length, 0);
  assert.ok(!updated.includes("Table users"));
  assert.ok(!updated.includes("users.id"));
});

test("deleteRelationshipFromSchema removes relationship between tables", () => {
  // SAMPLE_SOURCE has orders.customer_id > customers.id
  const updated = deleteRelationshipFromSchema(SAMPLE_SOURCE, "orders", "customer_id", "customers", "id");
  const schema = parseDbml(updated);
  assert.ok(
    !schema.relations.some(
      (r) =>
        (r.source.tableId.includes("orders") && r.target.tableId.includes("customers")) ||
        (r.source.tableId.includes("customers") && r.target.tableId.includes("orders"))
    )
  );
});

test("reconnectRelationshipInSchema updates target table and type", () => {
  const updated = reconnectRelationshipInSchema(
    SAMPLE_SOURCE,
    { sourceTable: "orders", sourceField: "customer_id", targetTable: "customers", targetField: "id" },
    { sourceTable: "orders", sourceField: "customer_id", targetTable: "addresses", targetField: "id", type: "-" }
  );
  const schema = parseDbml(updated);
  const rel = schema.relations.find((r) =>
    (r.source.tableId.includes("orders") && r.target.tableId.includes("addresses")) ||
    (r.source.tableId.includes("addresses") && r.target.tableId.includes("orders"))
  );
  assert.ok(rel);
});

test("deleteRelationshipFromSchema handles inline references without empty brackets", () => {
  const inlineDbml = `
Table users {
  id integer [pk]
  post_id integer [ref: > posts.id]
  org_id integer [null, ref: > orgs.id, note: 'organization link']
}
Table posts {
  id integer [pk]
}
Table orgs {
  id integer [pk]
}
`;

  // 1. Delete solo inline ref (should remove brackets completely)
  const soloDeleted = deleteRelationshipFromSchema(inlineDbml, "users", "post_id", "posts", "id");
  const soloSchema = parseDbml(soloDeleted);
  assert.equal(soloSchema.relations.length, 1);
  assert.ok(!soloDeleted.includes("post_id integer []"));

  // 2. Delete compound inline ref (should preserve null and note attributes)
  const compoundDeleted = deleteRelationshipFromSchema(inlineDbml, "users", "org_id", "orgs", "id");
  const compoundSchema = parseDbml(compoundDeleted);
  assert.equal(compoundSchema.relations.length, 1);
  assert.ok(compoundDeleted.includes("[null, note: 'organization link']"));

  // 3. Reconnect inline ref to another target
  const reconnected = reconnectRelationshipInSchema(
    inlineDbml,
    { sourceTable: "users", sourceField: "post_id", targetTable: "posts", targetField: "id" },
    { sourceTable: "users", sourceField: "post_id", targetTable: "orgs", targetField: "id", type: "<" }
  );
  const reconnectedSchema = parseDbml(reconnected);
  assert.equal(reconnectedSchema.relations.length, 2);
  const reconnectedRel = reconnectedSchema.relations.find((r) =>
    r.source.fieldNames.includes("post_id") || r.target.fieldNames.includes("post_id")
  );
  assert.ok(reconnectedRel);
});


