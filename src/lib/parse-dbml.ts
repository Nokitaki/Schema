import { Parser } from "@dbml/core";
import type { DiagramSchema, Endpoint, ParseError } from "./schema";

// Encoding each segment keeps quoted names containing dots unambiguous.
export const tableId = (schema: string, name: string) => `${encodeURIComponent(schema)}::${encodeURIComponent(name)}`;

function noteText(note: unknown): string {
  if (typeof note === "string") return note;
  if (note && typeof note === "object" && "value" in note) return String(note.value ?? "");
  return "";
}

function safeColor(color: unknown, fallback: string) {
  return typeof color === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color.toLowerCase() : fallback;
}

export function parseDbml(source: string): DiagramSchema {
  if (!source.trim()) return { tables: [], relations: [] };
  const database = new Parser().parse(source, "dbml");
  const tables = database.schemas.flatMap((schema) => schema.tables.map((table) => {
    const compositeKeys = new Set(table.indexes.filter((index) => index.pk)
      .flatMap((index) => index.columns.filter((column) => column.type === "column").map((column) => String(column.value))));
    return {
      id: tableId(schema.name, table.name),
      name: table.name,
      schema: schema.name,
      color: safeColor(table.headerColor, "#c5d8d1"),
      note: noteText(table.note),
      fields: table.fields.map((field) => {
        const type = field.type as { type_name: string; schemaName?: string; args?: string };
        const defaultValue = field.dbdefault as { value: unknown; type?: string } | undefined;
          const formattedType = type.args && !type.type_name.includes("(") ? `${type.type_name}(${type.args})` : type.type_name;
          return {
            name: field.name,
            type: `${type.schemaName && type.schemaName !== "public" ? `${type.schemaName}.` : ""}${formattedType}`,
          primaryKey: Boolean(field.pk || compositeKeys.has(field.name)),
          unique: Boolean(field.unique),
          notNull: Boolean(field.not_null || field.pk || compositeKeys.has(field.name)),
          increment: Boolean(field.increment),
          note: noteText(field.note),
          defaultValue: defaultValue ? String(defaultValue.value) : undefined,
        };
      }),
    };
  }));

  const relations = database.schemas.flatMap((schema) => schema.refs.map((ref, index) => {
    const endpoints = ref.endpoints.map((endpoint): Endpoint => {
      // Resolved fields handle aliases, schema qualifiers, and inline refs.
      const table = endpoint.fields[0]?.table;
      return {
        tableId: tableId(table?.schema.name ?? endpoint.schemaName ?? "public", table?.name ?? endpoint.tableName),
        fieldNames: endpoint.fieldNames,
        cardinality: String(endpoint.relation),
      };
    });
    return {
      id: `${encodeURIComponent(schema.name)}-ref-${index}`,
      name: ref.name || `${endpoints[0].fieldNames.join(", ")} → ${endpoints[1].fieldNames.join(", ")}`,
      source: endpoints[0],
      target: endpoints[1],
      color: ref.color ? safeColor(ref.color, "#94aaa2") : undefined,
    };
  }));
  return { tables, relations };
}

export function parseError(error: unknown): ParseError {
  const value = error as {
    message?: string;
    diags?: { message?: string; location?: { start?: { line?: number; column?: number } } }[];
    location?: { start?: { line?: number; column?: number } };
  };
  const first = value?.diags?.[0];
  const start = first?.location?.start ?? value?.location?.start;
  return {
    message: first?.message ?? value?.message ?? "This DBML could not be parsed. Check the syntax and try again.",
    line: start?.line,
    column: start?.column,
  };
}

export function updateTableHeaderColor(source: string, tableName: string, newColor: string): string {
  const normalizedColor = safeColor(newColor, "#c5d8d1");
  const escapedName = tableName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Matches "Table <name>" or "Table <schema>.<name>" or "Table "<name>"" with optional alias and settings
  const regex = new RegExp(
    `(^|\\n)([\\t ]*Table\\s+(?:[A-Za-z0-9_."]+\\.)?(?:${escapedName}|"${escapedName}")(?:\\s+as\\s+[A-Za-z0-9_"]+)?\\s*)(?:\\[([^\\]]*)\\])?([\\t ]*\\{)`,
    "i"
  );

  return source.replace(regex, (match, leadingNewline, tablePrefix, existingSettings, braceSuffix) => {
    if (existingSettings !== undefined) {
      if (/headercolor\s*:\s*#[0-9a-fA-F]{3,6}/i.test(existingSettings)) {
        const updated = existingSettings.replace(
          /headercolor\s*:\s*#[0-9a-fA-F]{3,6}/i,
          `headercolor: ${normalizedColor}`
        );
        return `${leadingNewline}${tablePrefix}[${updated}]${braceSuffix}`;
      } else {
        const trimmed = existingSettings.trim();
        const updated = trimmed ? `${trimmed}, headercolor: ${normalizedColor}` : `headercolor: ${normalizedColor}`;
        return `${leadingNewline}${tablePrefix}[${updated}]${braceSuffix}`;
      }
    } else {
      const formattedSuffix = braceSuffix.startsWith(" ") ? braceSuffix : ` ${braceSuffix.trimStart()}`;
      return `${leadingNewline}${tablePrefix.trimEnd()} [headercolor: ${normalizedColor}]${formattedSuffix}`;
    }
  });
}
