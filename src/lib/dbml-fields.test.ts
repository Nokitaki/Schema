import { test } from "node:test";
import assert from "node:assert/strict";
import { addFieldToTable, updateFieldInTable, deleteFieldFromTable } from "./dbml-fields";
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
