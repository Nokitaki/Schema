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
};

export const MAX_SOURCE_BYTES = 2 * 1024 * 1024;
export const TABLE_WIDTH = 284;
export const FIELD_HEIGHT = 32;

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
  connectedFields: string[] = []
) {
  if (displayMode === "headers") {
    return 62;
  }
  const visible = getTableVisibleFields(table, displayMode, foreignKeyFieldNames, connectedFields);
  const fieldCount = displayMode === "keys" ? Math.max(1, visible.length) : visible.length;
  return 62 + fieldCount * FIELD_HEIGHT + (showNotes && table.note && displayMode === "all" ? 48 : 0) + 10;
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

