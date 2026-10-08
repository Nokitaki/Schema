import { parseDbml } from "./parse-dbml";
import type { DiagramSchema, SchemaTable, SchemaField } from "./schema";

export interface SchemaDiffItem {
  id: string;
  changeType:
    | "table_add"
    | "table_delete"
    | "table_color"
    | "table_note"
    | "field_add"
    | "field_delete"
    | "field_modify"
    | "relation_add"
    | "relation_delete"
    | "remark_change"
    | "remark_delete"
    | "dbml_text";
  targetIdentifier: string;
  title: string;
  detail: string;
  oldValue: string | null;
  newValue: string | null;
  isIncluded: boolean;
}

export function computeSchemaDiff(
  canonicalDbml: string,
  forkDbml: string,
  canonicalRemarks: Record<string, string> = {},
  forkRemarks: Record<string, string> = {}
): SchemaDiffItem[] {
  const items: SchemaDiffItem[] = [];

  // 1. Parse DBML sources
  let canonicalSchema: DiagramSchema = { tables: [], relations: [] };
  let forkSchema: DiagramSchema = { tables: [], relations: [] };

  try {
    canonicalSchema = parseDbml(canonicalDbml || "");
  } catch {
    // If parse fails, fallback
  }

  try {
    forkSchema = parseDbml(forkDbml || "");
  } catch {
    // If parse fails, fallback
  }

  const canonicalTablesMap = new Map<string, SchemaTable>();
  canonicalSchema.tables.forEach((t) => canonicalTablesMap.set(t.name.toLowerCase(), t));

  const forkTablesMap = new Map<string, SchemaTable>();
  forkSchema.tables.forEach((t) => forkTablesMap.set(t.name.toLowerCase(), t));

  // Check added tables
  forkSchema.tables.forEach((fTable) => {
    const cTable = canonicalTablesMap.get(fTable.name.toLowerCase());
    if (!cTable) {
      items.push({
        id: `table_add-${fTable.name}`,
        changeType: "table_add",
        targetIdentifier: fTable.name,
        title: `Added table "${fTable.name}"`,
        detail: `${fTable.fields.length} field${fTable.fields.length === 1 ? "" : "s"}${fTable.note ? ` · Note: "${fTable.note}"` : ""}`,
        oldValue: null,
        newValue: JSON.stringify({ fields: fTable.fields.map(f => f.name) }),
        isIncluded: true,
      });
    }
  });

  // Check removed tables
  canonicalSchema.tables.forEach((cTable) => {
    const fTable = forkTablesMap.get(cTable.name.toLowerCase());
    if (!fTable) {
      items.push({
        id: `table_delete-${cTable.name}`,
        changeType: "table_delete",
        targetIdentifier: cTable.name,
        title: `Removed table "${cTable.name}"`,
        detail: `Originally had ${cTable.fields.length} field${cTable.fields.length === 1 ? "" : "s"}`,
        oldValue: JSON.stringify({ fields: cTable.fields.map(f => f.name) }),
        newValue: null,
        isIncluded: true,
      });
    }
  });

  // Check common tables for field changes & header color / note modifications
  forkSchema.tables.forEach((fTable) => {
    const cTable = canonicalTablesMap.get(fTable.name.toLowerCase());
    if (!cTable) return;

    // Header color change
    if (fTable.color && cTable.color && fTable.color.toLowerCase() !== cTable.color.toLowerCase()) {
      items.push({
        id: `table_color-${fTable.name}`,
        changeType: "table_color",
        targetIdentifier: fTable.name,
        title: `Header color changed on "${fTable.name}"`,
        detail: `${cTable.color} → ${fTable.color}`,
        oldValue: cTable.color,
        newValue: fTable.color,
        isIncluded: true,
      });
    }

    // DBML note change
    if ((fTable.note || "") !== (cTable.note || "")) {
      items.push({
        id: `table_note-${fTable.name}`,
        changeType: "table_note",
        targetIdentifier: fTable.name,
        title: `DBML note updated on "${fTable.name}"`,
        detail: fTable.note ? `"${fTable.note}"` : "Note removed",
        oldValue: cTable.note || null,
        newValue: fTable.note || null,
        isIncluded: true,
      });
    }

    const cFieldsMap = new Map<string, SchemaField>();
    cTable.fields.forEach((f) => cFieldsMap.set(f.name.toLowerCase(), f));

    const fFieldsMap = new Map<string, SchemaField>();
    fTable.fields.forEach((f) => fFieldsMap.set(f.name.toLowerCase(), f));

    // Added fields
    fTable.fields.forEach((fField) => {
      const cField = cFieldsMap.get(fField.name.toLowerCase());
      if (!cField) {
        const attributes: string[] = [`type: ${fField.type}`];
        if (fField.primaryKey) attributes.push("Primary Key");
        if (fField.notNull) attributes.push("Required");
        if (fField.unique) attributes.push("Unique");
        if (fField.defaultValue !== undefined) attributes.push(`Default: ${fField.defaultValue}`);
        if (fField.note) attributes.push(`Note: "${fField.note}"`);

        items.push({
          id: `field_add-${fTable.name}.${fField.name}`,
          changeType: "field_add",
          targetIdentifier: `${fTable.name}.${fField.name}`,
          title: `Added field "${fField.name}" in "${fTable.name}"`,
          detail: attributes.join(" · "),
          oldValue: null,
          newValue: JSON.stringify(fField),
          isIncluded: true,
        });
      }
    });

    // Removed fields
    cTable.fields.forEach((cField) => {
      const fField = fFieldsMap.get(cField.name.toLowerCase());
      if (!fField) {
        items.push({
          id: `field_delete-${cTable.name}.${cField.name}`,
          changeType: "field_delete",
          targetIdentifier: `${cTable.name}.${cField.name}`,
          title: `Removed field "${cField.name}" from "${cTable.name}"`,
          detail: `Was type: ${cField.type}`,
          oldValue: JSON.stringify(cField),
          newValue: null,
          isIncluded: true,
        });
      }
    });

    // Modified fields
    fTable.fields.forEach((fField) => {
      const cField = cFieldsMap.get(fField.name.toLowerCase());
      if (!cField) return;

      const diffs: string[] = [];
      if (fField.type !== cField.type) diffs.push(`Type: ${cField.type} → ${fField.type}`);
      if (fField.primaryKey !== cField.primaryKey) diffs.push(fField.primaryKey ? "Made Primary Key" : "Removed Primary Key");
      if (fField.notNull !== cField.notNull) diffs.push(fField.notNull ? "Made Required" : "Made Nullable");
      if (fField.unique !== cField.unique) diffs.push(fField.unique ? "Made Unique" : "Removed Unique");
      if ((fField.defaultValue || "") !== (cField.defaultValue || "")) diffs.push(`Default: ${cField.defaultValue ?? "none"} → ${fField.defaultValue ?? "none"}`);
      if ((fField.note || "") !== (cField.note || "")) diffs.push(`Note: "${cField.note || ""}" → "${fField.note || ""}"`);

      if (diffs.length > 0) {
        items.push({
          id: `field_modify-${fTable.name}.${fField.name}`,
          changeType: "field_modify",
          targetIdentifier: `${fTable.name}.${fField.name}`,
          title: `Modified field "${fField.name}" in "${fTable.name}"`,
          detail: diffs.join(" · "),
          oldValue: JSON.stringify(cField),
          newValue: JSON.stringify(fField),
          isIncluded: true,
        });
      }
    });
  });

  // Check relations
  const canonicalRelSet = new Set(
    canonicalSchema.relations.map((r) => `${r.source.tableId}.${r.source.fieldNames.join(",")}->${r.target.tableId}.${r.target.fieldNames.join(",")}`)
  );
  const forkRelSet = new Set(
    forkSchema.relations.map((r) => `${r.source.tableId}.${r.source.fieldNames.join(",")}->${r.target.tableId}.${r.target.fieldNames.join(",")}`)
  );

  forkSchema.relations.forEach((r) => {
    const key = `${r.source.tableId}.${r.source.fieldNames.join(",")}->${r.target.tableId}.${r.target.fieldNames.join(",")}`;
    if (!canonicalRelSet.has(key)) {
      items.push({
        id: `relation_add-${r.id}`,
        changeType: "relation_add",
        targetIdentifier: r.name,
        title: `Added relationship "${r.name}"`,
        detail: `From ${r.source.tableId.split("::")[1] || r.source.tableId} to ${r.target.tableId.split("::")[1] || r.target.tableId}`,
        oldValue: null,
        newValue: r.name,
        isIncluded: true,
      });
    }
  });

  canonicalSchema.relations.forEach((r) => {
    const key = `${r.source.tableId}.${r.source.fieldNames.join(",")}->${r.target.tableId}.${r.target.fieldNames.join(",")}`;
    if (!forkRelSet.has(key)) {
      items.push({
        id: `relation_delete-${r.id}`,
        changeType: "relation_delete",
        targetIdentifier: r.name,
        title: `Removed relationship "${r.name}"`,
        detail: `Was link between ${r.source.tableId.split("::")[1] || r.source.tableId} and ${r.target.tableId.split("::")[1] || r.target.tableId}`,
        oldValue: r.name,
        newValue: null,
        isIncluded: true,
      });
    }
  });

  // 2. Compare UI Remarks
  const allRemarkKeys = new Set([...Object.keys(canonicalRemarks), ...Object.keys(forkRemarks)]);
  allRemarkKeys.forEach((key) => {
    const canonicalVal = (canonicalRemarks[key] || "").trim();
    const forkVal = (forkRemarks[key] || "").trim();

    if (forkVal && forkVal !== canonicalVal) {
      const isField = key.includes(".");
      items.push({
        id: `remark_change-${key}`,
        changeType: "remark_change",
        targetIdentifier: key,
        title: isField ? `UI Remark on field "${key}"` : `UI Remark on table "${key}"`,
        detail: canonicalVal ? `Updated: "${forkVal}"` : `Added note: "${forkVal}"`,
        oldValue: canonicalVal || null,
        newValue: forkVal,
        isIncluded: true,
      });
    } else if (!forkVal && canonicalVal) {
      items.push({
        id: `remark_delete-${key}`,
        changeType: "remark_delete",
        targetIdentifier: key,
        title: `Cleared UI Remark on "${key}"`,
        detail: `Was: "${canonicalVal}"`,
        oldValue: canonicalVal,
        newValue: null,
        isIncluded: true,
      });
    }
  });

  // Fallback: if raw DBML text differs but no structural difference was detected (e.g. formatting or comments)
  if (items.length === 0 && canonicalDbml.trim() !== forkDbml.trim() && forkDbml.trim().length > 0) {
    items.push({
      id: "dbml_text-general",
      changeType: "dbml_text",
      targetIdentifier: "DBML Script",
      title: "DBML Formatting & Source Updates",
      detail: "Source code text modified compared to canonical schema",
      oldValue: null,
      newValue: null,
      isIncluded: true,
    });
  }

  return items;
}
