export interface SchemaField {
  name: string;
  type: string;
  primaryKey: boolean;
  unique: boolean;
  notNull: boolean;
  increment: boolean;
  note: string;
  defaultValue?: string;
}

export interface SchemaTable {
  id: string;
  name: string;
  schema: string;
  color: string;
  note: string;
  fields: SchemaField[];
}

export interface Endpoint {
  tableId: string;
  fieldNames: string[];
  cardinality: string;
}

export interface SchemaRelation {
  id: string;
  name: string;
  source: Endpoint;
  target: Endpoint;
  color?: string;
}

export interface DiagramSchema {
  tables: SchemaTable[];
  relations: SchemaRelation[];
}

export interface ParseError {
  message: string;
  line?: number;
  column?: number;
}

export type ParseResult = { schema: DiagramSchema } | { error: ParseError };
export type Positions = Record<string, { x: number; y: number }>;

export type RelationshipNotation = "crowsfoot" | "numeric";

export type CardinalityType =
  | "one-mandatory"   // || (One and Only One)
  | "one-optional"    // O| (Zero or One)
  | "many-mandatory"  // >| (One or More)
  | "many-optional"   // >O (Zero or Many)
  | "many"            // > (Many)
  | "one";            // | (One)

export function resolveCardinalityType(cardinality: string, notNull?: boolean): CardinalityType {
  const isMany = cardinality === "*" || cardinality.toLowerCase() === "many" || cardinality === ">";
  if (isMany) {
    if (notNull === true) return "many-mandatory";
    if (notNull === false) return "many-optional";
    return "many";
  }
  if (notNull === true) return "one-mandatory";
  if (notNull === false) return "one-optional";
  return "one";
}

export function cardinalityLabel(type: CardinalityType): string {
  switch (type) {
    case "one-mandatory": return "One and Only One (Mandatory)";
    case "one-optional": return "Zero or One (Optional)";
    case "many-mandatory": return "One or More (Mandatory)";
    case "many-optional": return "Zero or Many (Optional)";
    case "many": return "Many";
    case "one": return "One";
  }
}

export type TableDisplayMode = "all" | "keys" | "headers";

export interface ViewerSettings {
  visibilityZoom: number;
  jumpZoom: number;
  showNotes: boolean;
  showMinimap: boolean;
  relationshipNotation?: RelationshipNotation;
  pinnedTables?: Record<string, boolean>;
  showDetails?: boolean;
  tableDisplayMode?: TableDisplayMode;
  hideUnlinked?: boolean;
  showRemarksColumn?: boolean;
  remarksTableWidth?: number;
  remarksColumnWidth?: number;
  tableRemarksWidths?: Record<string, number>;
}

export const DEFAULT_SETTINGS: ViewerSettings = {
  visibilityZoom: 50,
  jumpZoom: 100,
  showNotes: true,
  showMinimap: true,
  relationshipNotation: "crowsfoot",
  pinnedTables: {},
  showDetails: true,
  tableDisplayMode: "all",
  hideUnlinked: false,
  showRemarksColumn: false,
  remarksTableWidth: 490,
  remarksColumnWidth: 200,
  tableRemarksWidths: {},
};

export const MAX_SOURCE_BYTES = 2 * 1024 * 1024;
export const TABLE_WIDTH = 284;
export const DEFAULT_REMARKS_COL_WIDTH = 200;
export const EMPTY_REMARKS_COL_WIDTH = 75;
export const MIN_AUTO_REMARKS_COL_WIDTH = 75;
export const MIN_EDITING_REMARKS_COL_WIDTH = 200;
export const MAX_AUTO_REMARKS_COL_WIDTH = 800;
export const MIN_REMARKS_COL_WIDTH = 75;
export const MAX_REMARKS_COL_WIDTH = 800;
export const TABLE_WIDTH_WITH_REMARKS = 484;
export const FIELD_HEIGHT = 32;

export function calculateAutoRemarksWidth(
  table: SchemaTable,
  remarks: Record<string, string> = {},
  visibleFields?: SchemaField[]
): number {
  const fields = visibleFields ?? table.fields;
  if (!fields || fields.length === 0) {
    return EMPTY_REMARKS_COL_WIDTH;
  }

  let maxLen = 0;
  for (const field of fields) {
    const targetKey = `${table.name}.${field.name}`;
    const text = (remarks[targetKey] || field.note || "").trim();
    if (!text) continue;
    const lines = text.split("\n");
    for (const line of lines) {
      const len = line.trim().length;
      if (len > maxLen) {
        maxLen = len;
      }
    }
  }

  if (maxLen === 0) {
    return EMPTY_REMARKS_COL_WIDTH;
  }

  // 10px sans font (~5.4px per character for uppercase & lowercase mix + spaces)
  // Badge horizontal padding (16px) + border (2px) + column cell margin & resizer room (18px) = 36px
  const neededWidth = Math.ceil(maxLen * 5.4 + 36);
  return Math.max(MIN_AUTO_REMARKS_COL_WIDTH, Math.min(MAX_AUTO_REMARKS_COL_WIDTH, neededWidth));
}

export function calculateTableBaseWidth(
  table: SchemaTable,
  visibleFields?: SchemaField[],
  showDetails: boolean = true
): number {
  const fields = visibleFields ?? table.fields;
  if (!fields || fields.length === 0) {
    return TABLE_WIDTH;
  }

  let maxNameLen = 0;
  for (const f of fields) {
    if (f.name.length > maxNameLen) {
      maxNameLen = f.name.length;
    }
  }

  const copyBtnSpace = !showDetails ? 22 : 0;
  const nameWidthNeeded = Math.ceil(maxNameLen * 6.8 + 12 + copyBtnSpace);
  const totalBaseNeeded = 146 + nameWidthNeeded;

  return Math.max(TABLE_WIDTH, Math.min(380, totalBaseNeeded));
}

export function resolveRemarksColumnWidth(
  tableId: string,
  settings?: {
    remarksColumnWidth?: number;
    remarksTableWidth?: number;
    tableRemarksWidths?: Record<string, number>;
  },
  table?: SchemaTable,
  remarks?: Record<string, string>,
  visibleFields?: SchemaField[]
): number {
  if (table) {
    const autoWidth = calculateAutoRemarksWidth(table, remarks, visibleFields);
    const manualWidth = settings?.tableRemarksWidths?.[tableId];
    if (typeof manualWidth === "number" && manualWidth >= MIN_REMARKS_COL_WIDTH && manualWidth <= MAX_REMARKS_COL_WIDTH) {
      // If table has no notes in any fields, always use the compact default (80px),
      // preventing stale manual widths from past test sessions from keeping empty tables wide.
      if (autoWidth === EMPTY_REMARKS_COL_WIDTH) {
        return EMPTY_REMARKS_COL_WIDTH;
      }
      return Math.max(autoWidth, manualWidth);
    }
    return autoWidth;
  }
  if (settings?.tableRemarksWidths && typeof settings.tableRemarksWidths[tableId] === "number") {
    return settings.tableRemarksWidths[tableId];
  }
  if (typeof settings?.remarksColumnWidth === "number" && settings.remarksColumnWidth > 0) {
    if (settings.remarksColumnWidth >= 360 && (settings.remarksColumnWidth === 490 || settings.remarksColumnWidth === 590 || settings.remarksColumnWidth === 690)) {
      return settings.remarksColumnWidth - TABLE_WIDTH;
    }
    return settings.remarksColumnWidth;
  }
  if (typeof settings?.remarksTableWidth === "number" && settings.remarksTableWidth >= 360) {
    return settings.remarksTableWidth - TABLE_WIDTH;
  }
  return DEFAULT_REMARKS_COL_WIDTH;
}

export function getTableWidth(
  showRemarksColumn = false,
  remarksColWidth?: number,
  baseWidth: number = TABLE_WIDTH
): number {
  if (!showRemarksColumn) return TABLE_WIDTH;
  const colWidth = typeof remarksColWidth === "number" && remarksColWidth > 0
    ? (remarksColWidth >= 360 && (remarksColWidth === 490 || remarksColWidth === 590 || remarksColWidth === 690)
        ? remarksColWidth - TABLE_WIDTH
        : remarksColWidth)
    : DEFAULT_REMARKS_COL_WIDTH;
  return baseWidth + colWidth;
}

export function estimateFieldRemarksHeight(
  remarkText: string,
  colWidth: number = DEFAULT_REMARKS_COL_WIDTH
): number {
  if (!remarkText || !remarkText.trim()) return FIELD_HEIGHT;
  const usableWidth = Math.max(50, colWidth - 18);
  const charsPerLine = Math.max(10, Math.floor(usableWidth / 5.8));
  const paragraphs = remarkText.split("\n");
  let totalLines = 0;
  for (const p of paragraphs) {
    totalLines += Math.max(1, Math.ceil(p.trim().length / charsPerLine));
  }
  if (totalLines <= 1) {
    return FIELD_HEIGHT;
  }
  // 12px container padding + 8px badge padding + totalLines * 13.5px line-height + 2px safety
  return Math.max(FIELD_HEIGHT, Math.ceil(22 + totalLines * 13.5));
}

export function getTableVisibleFields(
  table: SchemaTable,
  displayMode: TableDisplayMode = "all",
  foreignKeyFieldNames: string[] = [],
  connectedFields: string[] = []
): SchemaField[] {
  if (displayMode === "headers") {
    return [];
  }
  if (displayMode === "keys") {
    return table.fields.filter(
      (f) => f.primaryKey || foreignKeyFieldNames.includes(f.name) || connectedFields.includes(f.name)
    );
  }
  return table.fields;
}

export function tableHeight(
  table: SchemaTable,
  showNotes = true,
  displayMode: TableDisplayMode = "all",
  foreignKeyFieldNames: string[] = [],
  connectedFields: string[] = [],
  showRemarksColumn = false,
  remarksWidth: number = DEFAULT_REMARKS_COL_WIDTH,
  remarks: Record<string, string> = {}
) {
  if (displayMode === "headers") {
    return 62;
  }
  const visible = getTableVisibleFields(table, displayMode, foreignKeyFieldNames, connectedFields);
  const headerRowHeight = showRemarksColumn && visible.length > 0 ? 22 : 0;
  
  let fieldsHeight = 0;
  if (showRemarksColumn) {
    if (displayMode === "keys" && visible.length === 0) {
      fieldsHeight = FIELD_HEIGHT;
    } else {
      for (const field of visible) {
        const targetKey = `${table.name}.${field.name}`;
        const remarkText = (remarks[targetKey] || field.note || "").trim();
        fieldsHeight += estimateFieldRemarksHeight(remarkText, remarksWidth);
      }
    }
  } else {
    const fieldCount = displayMode === "keys" ? Math.max(1, visible.length) : visible.length;
    fieldsHeight = fieldCount * FIELD_HEIGHT;
  }

  return 62 + headerRowHeight + fieldsHeight + (showNotes && (table.note || remarks[table.name]) && displayMode === "all" ? 48 : 0) + 10;
}

export function getLinkedTableIds(relations: SchemaRelation[]): Set<string> {
  const linked = new Set<string>();
  for (const relation of relations) {
    linked.add(relation.source.tableId);
    linked.add(relation.target.tableId);
  }
  return linked;
}

export function displayTableName(table: SchemaTable) {
  return table.schema === "public" ? table.name : `${table.schema}.${table.name}`;
}

export function handleId(fieldName: string, side: "left" | "right") {
  return `${encodeURIComponent(fieldName)}-${side}`;
}

export function headerTextColor(color: string) {
  const hex = color.replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const channels = [0, 2, 4].map((offset) => {
    const value = parseInt(full.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? "#142320" : "#ffffff";
}

export interface FieldForeignKey {
  relation: SchemaRelation;
  targetTableId: string;
  targetTableName: string;
  targetFieldName: string;
}

export function getFieldForeignKeys(
  schema: DiagramSchema,
  tableId: string,
  fieldName: string
): FieldForeignKey[] {
  const table = schema.tables.find((t) => t.id === tableId);
  if (!table) return [];
  const field = table.fields.find((f) => f.name === fieldName);
  if (!field) return [];

  const foreignKeys: FieldForeignKey[] = [];

  for (const relation of schema.relations) {
    const isSource = relation.source.tableId === tableId && relation.source.fieldNames.includes(fieldName);
    const isTarget = relation.target.tableId === tableId && relation.target.fieldNames.includes(fieldName);

    if (!isSource && !isTarget) continue;

    const myEndpoint = isSource ? relation.source : relation.target;
    const otherEndpoint = isSource ? relation.target : relation.source;

    const myCard = myEndpoint.cardinality;
    const otherCard = otherEndpoint.cardinality;

    const otherTable = schema.tables.find((t) => t.id === otherEndpoint.tableId);
    const fieldIndex = myEndpoint.fieldNames.indexOf(fieldName);
    const targetFieldName = otherEndpoint.fieldNames[fieldIndex] || otherEndpoint.fieldNames[0] || "";
    const otherField = otherTable?.fields.find((f) => f.name === targetFieldName);

    let isFk = false;

    if (myCard === "*" || myCard === ">") {
      isFk = true;
    } else if (otherCard === "*" || otherCard === ">") {
      isFk = false;
    } else {
      // 1-to-1 or unconstrained
      if (!field.primaryKey && otherField?.primaryKey) {
        isFk = true;
      } else if (field.primaryKey && !otherField?.primaryKey) {
        isFk = false;
      } else {
        if (isTarget) {
          isFk = true;
        } else if (isSource && fieldName.toLowerCase().endsWith("_id") && !targetFieldName.toLowerCase().endsWith("_id")) {
          isFk = true;
        }
      }
    }

    if (isFk) {
      const targetTableName = otherTable ? displayTableName(otherTable) : (otherEndpoint.tableId.split("::")[1] || otherEndpoint.tableId);
      if (!foreignKeys.some((fk) => fk.targetTableId === otherEndpoint.tableId && fk.targetFieldName === targetFieldName)) {
        foreignKeys.push({
          relation,
          targetTableId: otherEndpoint.tableId,
          targetTableName,
          targetFieldName,
        });
      }
    }
  }

  return foreignKeys;
}

export function isFieldForeignKey(
  schema: DiagramSchema,
  tableId: string,
  fieldName: string
): boolean {
  return getFieldForeignKeys(schema, tableId, fieldName).length > 0;
}

