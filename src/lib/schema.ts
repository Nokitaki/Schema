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

export interface ViewerSettings {
  visibilityZoom: number;
  jumpZoom: number;
  showNotes: boolean;
  showMinimap: boolean;
  relationshipNotation?: RelationshipNotation;
}

export const DEFAULT_SETTINGS: ViewerSettings = {
  visibilityZoom: 50,
  jumpZoom: 100,
  showNotes: true,
  showMinimap: true,
  relationshipNotation: "crowsfoot",
};

export const MAX_SOURCE_BYTES = 2 * 1024 * 1024;
export const TABLE_WIDTH = 284;
export const FIELD_HEIGHT = 32;

export function tableHeight(table: SchemaTable, showNotes = true) {
  return 62 + table.fields.length * FIELD_HEIGHT + (showNotes && table.note ? 48 : 0) + 10;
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
