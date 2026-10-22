import { parseDbml } from "./parse-dbml";
import type { SchemaField } from "./schema";

export interface FieldRelationshipInput {
  type: ">" | "<" | "-" | "<>";
  targetTable: string;
  targetField: string;
  targetOptional?: boolean;
}

export interface FieldInput {
  name: string;
  type: string;
  primaryKey?: boolean;
  notNull?: boolean;
  unique?: boolean;
  increment?: boolean;
  defaultValue?: string;
  note?: string;
  relationship?: FieldRelationshipInput | null;
}

/**
 * Formats a DBML field line with settings.
 */
export function formatFieldLine(
  field: FieldInput,
  indent = "  ",
  extraSettings: string[] = []
): string {
  const settings: string[] = [];

  if (field.primaryKey) {
    settings.push("pk");
  }
  if (field.notNull && !field.primaryKey) {
    // Note: pk implies not null in DBML, but if not pk, we output not null
    settings.push("not null");
  } else if (field.notNull && field.primaryKey) {
    // Keep it clean: 'pk' is standard
  }
  if (field.unique) {
    settings.push("unique");
  }
  if (field.increment) {
    settings.push("increment");
  }
  if (field.defaultValue !== undefined && field.defaultValue.trim() !== "") {
    const rawVal = field.defaultValue.trim();
    if (
      (rawVal.startsWith("'") && rawVal.endsWith("'")) ||
      (rawVal.startsWith("`") && rawVal.endsWith("`")) ||
      /^(?:true|false|null|\d+(?:\.\d+)?)$/i.test(rawVal)
    ) {
      settings.push(`default: ${rawVal}`);
    } else {
      settings.push(`default: '${rawVal.replace(/'/g, "\\'")}'`);
    }
  }
  if (field.note !== undefined && field.note.trim() !== "") {
    settings.push(`note: '${field.note.trim().replace(/'/g, "\\'")}'`);
  }

  // Handle relationship
  if (field.relationship && field.relationship.targetTable && field.relationship.targetField) {
    const relType = field.relationship.type || ">";
    const targetTableFmt = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field.relationship.targetTable)
      ? field.relationship.targetTable
      : `"${field.relationship.targetTable}"`;
    const targetFieldFmt = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field.relationship.targetField)
      ? field.relationship.targetField
      : `"${field.relationship.targetField}"`;
    settings.push(`ref: ${relType} ${targetTableFmt}.${targetFieldFmt}`);
  }

  for (const extra of extraSettings) {
    if (field.relationship !== undefined && /^ref\s*:/i.test(extra.trim())) {
      continue; // Overridden by field.relationship
    }
    if (!settings.includes(extra)) {
      settings.push(extra);
    }
  }

  const name = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field.name) ? field.name : `"${field.name}"`;
  const type = field.type.trim();

  if (settings.length > 0) {
    return `${indent}${name} ${type} [${settings.join(", ")}]`;
  }
  return `${indent}${name} ${type}`;
}

export interface TableBlockLocation {
  tableStart: number;
  openBrace: number;
  closeBrace: number;
  body: string;
  indent: string;
}

/**
 * Finds the exact boundaries of a Table block in DBML source text.
 */
export function findTableBlock(source: string, tableName: string): TableBlockLocation | null {
  const escaped = tableName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Match "Table [schema.]tableName [as alias] [settings] {"
  const headerRegex = new RegExp(
    `(?:^|\\n)([\\t ]*Table\\s+(?:[A-Za-z0-9_."]+\\.)?(?:${escaped}|"${escaped}")(?:\\s+as\\s+[A-Za-z0-9_"]+)?(?:\\s*\\[[^\\]]*\\])?\\s*)(\\{)`,
    "i"
  );
  const match = headerRegex.exec(source);
  if (!match) return null;

  const openBrace = match.index + match[0].length - 1;
  const tableStart = match.index + (match[0].startsWith("\n") ? 1 : 0);

  // Scan forward to match the closing brace, respecting comments and strings
  let depth = 1;
  let i = openBrace + 1;
  while (i < source.length && depth > 0) {
    const ch = source[i];

    // Single-line comment
    if (ch === "/" && source[i + 1] === "/") {
      const nextNl = source.indexOf("\n", i + 2);
      i = nextNl === -1 ? source.length : nextNl + 1;
      continue;
    }
    // Block comment
    if (ch === "/" && source[i + 1] === "*") {
      const endCmt = source.indexOf("*/", i + 2);
      i = endCmt === -1 ? source.length : endCmt + 2;
      continue;
    }
    // Triple single-quotes
    if (source.startsWith("'''", i)) {
      const endQ = source.indexOf("'''", i + 3);
      i = endQ === -1 ? source.length : endQ + 3;
      continue;
    }
    // Triple double-quotes
    if (source.startsWith('"""', i)) {
      const endQ = source.indexOf('"""', i + 3);
      i = endQ === -1 ? source.length : endQ + 3;
      continue;
    }
    // Single quotes
    if (ch === "'") {
      let j = i + 1;
      while (j < source.length && source[j] !== "'") {
        if (source[j] === "\\") j++;
        j++;
      }
      i = j + 1;
      continue;
    }
    // Double quotes
    if (ch === '"') {
      let j = i + 1;
      while (j < source.length && source[j] !== '"') {
        if (source[j] === "\\") j++;
        j++;
      }
      i = j + 1;
      continue;
    }
    // Backticks
    if (ch === "`") {
      let j = i + 1;
      while (j < source.length && source[j] !== "`") {
        if (source[j] === "\\") j++;
        j++;
      }
      i = j + 1;
      continue;
    }

    if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const body = source.slice(openBrace + 1, i);
        // Detect indent from first non-empty indented line in body
        const indentMatch = body.match(/\n([ \t]+)\S/);
        const indent = indentMatch ? indentMatch[1] : "  ";
        return {
          tableStart,
          openBrace,
          closeBrace: i,
          body,
          indent,
        };
      }
    }
    i++;
  }
  return null;
}

/**
 * Adds a new field to a specified table in DBML source.
 */
export function addFieldToTable(source: string, tableName: string, field: FieldInput): string {
  const block = findTableBlock(source, tableName);
  if (!block) {
    throw new Error(`Table "${tableName}" not found in DBML.`);
  }

  const newFieldLine = formatFieldLine(field, block.indent);
  const body = block.body;

  // Find where to insert the field in the body.
  // Fields should be placed before table notes or indexes blocks.
  const noteOrIndexesRegex = /(?:^|\n)([ \t]*(?:Note\s*:|indexes\s*\{))/i;
  const match = noteOrIndexesRegex.exec(body);

  let newBody: string;
  if (match) {
    // Insert before the Note: or indexes block
    const insertIdx = match.index + (match[0].startsWith("\n") ? 1 : 0);
    const before = body.slice(0, insertIdx);
    const after = body.slice(insertIdx);
    // Ensure newline separation
    const cleanBefore = before.endsWith("\n") ? before : before + "\n";
    newBody = `${cleanBefore}${newFieldLine}\n\n${after.trimStart()}`;
  } else {
    // Insert at the end of the body
    const trimmedBody = body.trimEnd();
    if (trimmedBody.length === 0) {
      newBody = `\n${newFieldLine}\n`;
    } else {
      newBody = `${trimmedBody}\n${newFieldLine}\n`;
    }
  }

  let result = source.slice(0, block.openBrace + 1) + newBody + source.slice(block.closeBrace);
  if (
    field.relationship?.targetOptional !== undefined &&
    field.relationship.targetTable &&
    field.relationship.targetField
  ) {
    result = syncTargetFieldModality(
      result,
      field.relationship.targetTable,
      field.relationship.targetField,
      field.relationship.targetOptional
    );
  }

  // Verify DBML parse
  parseDbml(result);
  return result;
}

/**
 * Synchronizes the target field nullability in its table block if not a primary key.
 */
export function syncTargetFieldModality(
  source: string,
  targetTableName: string,
  targetFieldName: string,
  targetOptional: boolean
): string {
  const block = findTableBlock(source, targetTableName);
  if (!block) return source;

  const escaped = targetFieldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const fieldLineRegex = new RegExp(`(^|\\n)([\\t ]*(?:"${escaped}"|${escaped})\\s+[^\\n\\r]*)`, "m");
  const match = fieldLineRegex.exec(block.body);
  if (!match) return source;

  const oldLine = match[2];
  // If it's a primary key, do not modify nullability (PKs must remain mandatory)
  if (/\[[^\]]*\bpk\b[^\]]*\]/i.test(oldLine)) return source;

  let newLine = oldLine;
  const hasNotNull = /\[[^\]]*\bnot\s+null\b[^\]]*\]/i.test(oldLine);

  if (targetOptional && hasNotNull) {
    // Remove "not null"
    newLine = oldLine
      .replace(/(\[\s*)not\s+null\s*,\s*/i, "$1")
      .replace(/,\s*not\s+null\s*(\])/i, "$1")
      .replace(/\[\s*not\s+null\s*\]/i, "");
  } else if (!targetOptional && !hasNotNull) {
    // Add "not null"
    if (/\[([^\]]+)\]/.test(oldLine)) {
      newLine = oldLine.replace(/\[([^\]]+)\]/, "[not null, $1]");
    } else {
      newLine = `${oldLine} [not null]`;
    }
  }

  if (newLine !== oldLine) {
    const updatedBody = block.body.replace(oldLine, newLine);
    const updatedSource = source.slice(0, block.openBrace + 1) + updatedBody + source.slice(block.closeBrace);
    try {
      parseDbml(updatedSource);
      return updatedSource;
    } catch {
      return source;
    }
  }
  return source;
}

/**
 * Updates an existing field in a table.
 */
export function updateFieldInTable(
  source: string,
  tableName: string,
  oldFieldName: string,
  updatedField: FieldInput
): string {
  const block = findTableBlock(source, tableName);
  if (!block) {
    throw new Error(`Table "${tableName}" not found in DBML.`);
  }

  const escapedOld = oldFieldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Match field line: e.g. "  email varchar(255) [not null, unique]"
  const fieldLineRegex = new RegExp(
    `(^|\\n)([\\t ]*(?:"${escapedOld}"|${escapedOld})\\s+[^\\n\\r]*)`,
    "m"
  );
  const lineMatch = fieldLineRegex.exec(block.body);
  if (!lineMatch) {
    throw new Error(`Field "${oldFieldName}" not found in table "${tableName}".`);
  }

  const oldLine = lineMatch[2];

  // Preserve any inline ref or custom settings not controlled by the form
  const extraSettings: string[] = [];
  const settingsMatch = oldLine.match(/\[([^\]]+)\]/);
  if (settingsMatch) {
    const rawItems = settingsMatch[1].split(",");
    for (const item of rawItems) {
      const trimmed = item.trim();
      if (/^ref\s*:/i.test(trimmed)) {
        extraSettings.push(trimmed);
      }
    }
  }

  const newLine = formatFieldLine(updatedField, block.indent, extraSettings);
  const updatedBody = block.body.replace(oldLine, newLine);

  let result = source.slice(0, block.openBrace + 1) + updatedBody + source.slice(block.closeBrace);

  // If the field name changed, update references throughout the DBML
  if (oldFieldName !== updatedField.name) {
    const escapedTable = tableName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Replace "tableName.oldFieldName" with "tableName.newFieldName"
    const refRegex = new RegExp(`(\\b(?:${escapedTable}|"${escapedTable}")\\.)(?:"${escapedOld}"|${escapedOld})\\b`, "g");
    result = result.replace(refRegex, `$1${updatedField.name}`);
  }

  // If relationship was explicitly modified (set or cleared), remove any old standalone Ref: line for this field
  if (updatedField.relationship !== undefined) {
    const escapedTable = tableName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const standaloneRefRegex = new RegExp(
      `(^|\\r?\\n)[\\t ]*(?:Ref(?:\\s+[A-Za-z0-9_"]+)?\\s*:\\s*)[^\\n\\r]*\\b(?:${escapedTable}|"${escapedTable}")\\.(?:"${escapedOld}"|${escapedOld})\\b[^\\n\\r]*`,
      "gim"
    );
    result = result.replace(standaloneRefRegex, "");

    if (
      updatedField.relationship &&
      updatedField.relationship.targetOptional !== undefined &&
      updatedField.relationship.targetTable &&
      updatedField.relationship.targetField
    ) {
      result = syncTargetFieldModality(
        result,
        updatedField.relationship.targetTable,
        updatedField.relationship.targetField,
        updatedField.relationship.targetOptional
      );
    }
  }

  parseDbml(result);
  return result;
}

/**
 * Deletes a field from a table and cleans up any references pointing to it.
 */
export function deleteFieldFromTable(
  source: string,
  tableName: string,
  fieldName: string
): string {
  const block = findTableBlock(source, tableName);
  if (!block) {
    throw new Error(`Table "${tableName}" not found in DBML.`);
  }

  const escapedField = fieldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Match the field line including leading newline
  const fieldLineRegex = new RegExp(
    `(\\r?\\n)?[\\t ]*(?:"${escapedField}"|${escapedField})\\s+[^\\n\\r]*(?=\\r?\\n|$)`,
    "m"
  );

  const updatedBody = block.body.replace(fieldLineRegex, "");
  let result = source.slice(0, block.openBrace + 1) + updatedBody + source.slice(block.closeBrace);

  // Clean up any standalone Ref: lines referencing this table.field
  const escapedTable = tableName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const standaloneRefRegex = new RegExp(
    `(^|\\r?\\n)[\\t ]*(?:Ref(?:\\s+[A-Za-z0-9_"]+)?\\s*:\\s*)[^\\n\\r]*\\b(?:${escapedTable}|"${escapedTable}")\\.(?:"${escapedField}"|${escapedField})\\b[^\\n\\r]*`,
    "gim"
  );
  result = result.replace(standaloneRefRegex, "");

  // Clean up any inline refs in other tables pointing to this table.field
  // e.g. [..., ref: > customers.id, ...] -> remove ref item
  const inlineRefRegex = new RegExp(
    `,?\\s*ref\\s*:\\s*[><\\-]\\s*(?:${escapedTable}|"${escapedTable}")\\.(?:"${escapedField}"|${escapedField})`,
    "gi"
  );
  result = result.replace(inlineRefRegex, "");

  parseDbml(result);
  return result;
}

export interface TableInput {
  name: string;
  schema?: string;
  color?: string;
  note?: string;
  fields?: FieldInput[];
}

/**
 * Adds a new table to DBML source.
 */
export function addTableToSchema(source: string, tableInput: TableInput): string {
  const cleanName = tableInput.name.trim();
  if (!cleanName) {
    throw new Error("Table name is required.");
  }
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleanName)) {
    throw new Error("Table name must start with a letter/underscore and contain only alphanumeric characters.");
  }

  // Check if table block exists
  if (findTableBlock(source, cleanName)) {
    throw new Error(`A table named "${cleanName}" already exists.`);
  }

  const fields = tableInput.fields && tableInput.fields.length > 0
    ? tableInput.fields
    : [{ name: "id", type: "integer", primaryKey: true, increment: true }];

  const qualifiedName = tableInput.schema && tableInput.schema.trim()
    ? `${tableInput.schema.trim()}.${cleanName}`
    : cleanName;

  const colorAttr = tableInput.color && tableInput.color.trim()
    ? ` [headercolor: ${tableInput.color.trim()}]`
    : "";

  let block = `\nTable ${qualifiedName}${colorAttr} {\n`;
  for (const f of fields) {
    block += formatFieldLine(f, "  ") + "\n";
  }

  if (tableInput.note && tableInput.note.trim()) {
    const escapedNote = tableInput.note.trim().replace(/'/g, "\\'");
    block += `  Note: '${escapedNote}'\n`;
  }
  block += `}\n`;

  const updatedSource = source.trimEnd() + "\n" + block;
  parseDbml(updatedSource);
  return updatedSource;
}

/**
 * Deletes a table and all references to it from DBML source.
 */
export function deleteTableFromSchema(source: string, tableName: string): string {
  const block = findTableBlock(source, tableName);
  if (!block) {
    throw new Error(`Table "${tableName}" not found in DBML.`);
  }

  // Also remove settings brackets on the table header if present, up to newline
  let cutEnd = block.closeBrace + 1;
  const trailingRest = source.slice(cutEnd);
  const trailingHeaderColorMatch = trailingRest.match(/^[ \t]*\[[^\]]*\][ \t]*/);
  if (trailingHeaderColorMatch) {
    cutEnd += trailingHeaderColorMatch[0].length;
  }
  if (source[cutEnd] === "\n") cutEnd++;
  else if (source.startsWith("\r\n", cutEnd)) cutEnd += 2;

  let result = source.slice(0, block.tableStart) + source.slice(cutEnd);

  // Clean up standalone Ref: lines mentioning this table
  const escapedTable = tableName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const refRegex = new RegExp(
    `(^|\\r?\\n)[\\t ]*(?:Ref(?:\\s+[A-Za-z0-9_"]+)?\\s*:\\s*)[^\\n\\r]*\\b(?:${escapedTable}|"${escapedTable}")\\.[^\\n\\r]*`,
    "gim"
  );
  result = result.replace(refRegex, "");

  // Clean up inline refs in other tables pointing to this table
  const inlineTargetPattern = `(?:(?:[A-Za-z0-9_"]+\\.)?(?:${escapedTable}|"${escapedTable}")\\.[a-zA-Z0-9_"]+)`;
  const inlineRefPattern = new RegExp(`ref\\s*:\\s*[><\\-]{1,2}\\s*${inlineTargetPattern}`, "i");

  result = result.replace(/\[([^\]]*)\]/g, (match, inside) => {
    if (!inlineRefPattern.test(inside)) {
      return match;
    }

    const cleaned = inside
      .replace(new RegExp(`,?\\s*ref\\s*:\\s*[><\\-]{1,2}\\s*${inlineTargetPattern}\\s*,?`, "gi"), (m: string) => {
        if (m.startsWith(",") && m.endsWith(",")) return ", ";
        return "";
      })
      .trim()
      .replace(/^,\s*/, "")
      .replace(/,\s*$/, "")
      .replace(/\s*,\s*/g, ", ");

    if (!cleaned) {
      return "";
    }
    return `[${cleaned}]`;
  });

  // Clean trailing spaces before end of line
  result = result.replace(/[ \t]+(?=\r?\n)/g, "");

  parseDbml(result);
  return result;
}

function formatDbmlIdentifier(name: string): string {
  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return name;
  return `"${name.replace(/"/g, '\\"')}"`;
}

/**
 * Disconnects (deletes) a relationship between two tables in DBML source.
 */
export function deleteRelationshipFromSchema(
  source: string,
  sourceTable: string,
  sourceField: string,
  targetTable: string,
  targetField: string
): string {
  const escA = sourceTable.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escF_A = sourceField.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escB = targetTable.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escF_B = targetField.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // 1. Standalone Ref: single line (in either direction)
  const standaloneRefRegex = new RegExp(
    `^[\\t ]*(?:Ref(?:\\s+[A-Za-z0-9_"]+)?\\s*:\\s*)(?:(?:[A-Za-z0-9_"]+\\.)?(?:${escA}|"${escA}")\\.(?:${escF_A}|"${escF_A}")\\s*[><\\-]{1,2}\\s*(?:[A-Za-z0-9_"]+\\.)?(?:${escB}|"${escB}")\\.(?:${escF_B}|"${escF_B}")|(?:[A-Za-z0-9_"]+\\.)?(?:${escB}|"${escB}")\\.(?:${escF_B}|"${escF_B}")\\s*[><\\-]{1,2}\\s*(?:[A-Za-z0-9_"]+\\.)?(?:${escA}|"${escA}")\\.(?:${escF_A}|"${escF_A}"))[^\\r\\n]*\\r?\\n?`,
    "gim"
  );
  let result = source.replace(standaloneRefRegex, "");

  // 2. Standalone Ref: block syntax Ref { TableA.fieldA > TableB.fieldB }
  const refBlockRegex = new RegExp(
    `^[\\t ]*Ref(?:\\s+[A-Za-z0-9_"]+)?\\s*\\{[\\s\\S]*?(?:(?:[A-Za-z0-9_"]+\\.)?(?:${escA}|"${escA}")\\.(?:${escF_A}|"${escF_A}")\\s*[><\\-]{1,2}\\s*(?:[A-Za-z0-9_"]+\\.)?(?:${escB}|"${escB}")\\.(?:${escF_B}|"${escF_B}")|(?:[A-Za-z0-9_"]+\\.)?(?:${escB}|"${escB}")\\.(?:${escF_B}|"${escF_B}")\\s*[><\\-]{1,2}\\s*(?:[A-Za-z0-9_"]+\\.)?(?:${escA}|"${escA}")\\.(?:${escF_A}|"${escF_A}"))[\\s\\S]*?\\}\\r?\\n?`,
    "gim"
  );
  result = result.replace(refBlockRegex, "");

  // 3. Inline refs inside field brackets [...]
  const targetPattern = `(?:(?:[A-Za-z0-9_"]+\\.)?(?:${escB}|"${escB}")\\.(?:${escF_B}|"${escF_B}")|(?:[A-Za-z0-9_"]+\\.)?(?:${escA}|"${escA}")\\.(?:${escF_A}|"${escF_A}"))`;
  const inlineRefPattern = new RegExp(`ref\\s*:\\s*[><\\-]{1,2}\\s*${targetPattern}`, "i");

  result = result.replace(/\[([^\]]*)\]/g, (match, inside) => {
    if (!inlineRefPattern.test(inside)) {
      return match;
    }

    const cleaned = inside
      .replace(new RegExp(`,?\\s*ref\\s*:\\s*[><\\-]{1,2}\\s*${targetPattern}\\s*,?`, "gi"), (m: string) => {
        if (m.startsWith(",") && m.endsWith(",")) return ", ";
        return "";
      })
      .trim()
      .replace(/^,\s*/, "")
      .replace(/,\s*$/, "")
      .replace(/\s*,\s*/g, ", ");

    if (!cleaned) {
      return "";
    }
    return `[${cleaned}]`;
  });

  // Clean trailing spaces before end of line
  result = result.replace(/[ \t]+(?=\r?\n)/g, "");

  parseDbml(result);
  return result;
}

/**
 * Reconnects an existing relationship to new endpoints/cardinality.
 */
export function reconnectRelationshipInSchema(
  source: string,
  oldParams: { sourceTable: string; sourceField: string; targetTable: string; targetField: string },
  newParams: { sourceTable: string; sourceField: string; targetTable: string; targetField: string; type: ">" | "<" | "-" | "<>" }
): string {
  // Delete the old connection first
  const cleanSource = deleteRelationshipFromSchema(
    source,
    oldParams.sourceTable,
    oldParams.sourceField,
    oldParams.targetTable,
    oldParams.targetField
  );

  const sTbl = formatDbmlIdentifier(newParams.sourceTable);
  const sFld = formatDbmlIdentifier(newParams.sourceField);
  const tTbl = formatDbmlIdentifier(newParams.targetTable);
  const tFld = formatDbmlIdentifier(newParams.targetField);
  const refLine = `\nRef: ${sTbl}.${sFld} ${newParams.type} ${tTbl}.${tFld}\n`;
  const result = cleanSource.trimEnd() + "\n" + refLine;

  parseDbml(result);
  return result;
}
