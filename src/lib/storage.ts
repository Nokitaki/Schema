import { DEFAULT_SETTINGS, MAX_SOURCE_BYTES, type Positions, type ViewerSettings, type TableDisplayMode } from "./schema";
import { SAMPLE_NAME, SAMPLE_SOURCE } from "./sample";

export const STORAGE_KEY = "schema:workspace:v1";
export interface SavedWorkspace {
  version: 1;
  name: string;
  source: string;
  appliedSource: string;
  positions: Positions;
  settings: ViewerSettings;
}
export const INITIAL_WORKSPACE: SavedWorkspace = {
  version: 1, name: SAMPLE_NAME, source: SAMPLE_SOURCE, appliedSource: SAMPLE_SOURCE,
  positions: {}, settings: DEFAULT_SETTINGS,
};

export function decodeWorkspace(raw: string | null): SavedWorkspace {
  if (!raw) return INITIAL_WORKSPACE;
  const value = JSON.parse(raw) as Partial<SavedWorkspace>;
  if (value.version !== 1 || typeof value.source !== "string" || typeof value.appliedSource !== "string" || value.source.length > MAX_SOURCE_BYTES || value.appliedSource.length > MAX_SOURCE_BYTES) {
    throw new Error("Saved workspace is invalid.");
  }
  const settings = value.settings;
  const percentage = (input: unknown, fallback: number) => typeof input === "number" && Number.isFinite(input) ? Math.max(15, Math.min(200, input)) : fallback;
  const positions: Positions = {};
  if (value.positions && typeof value.positions === "object") {
    for (const [id, point] of Object.entries(value.positions)) {
      if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) positions[id] = { x: point.x, y: point.y };
    }
  }
  const pinnedTables: Record<string, boolean> = {};
  if (settings?.pinnedTables && typeof settings.pinnedTables === "object") {
    for (const [id, point] of Object.entries(settings.pinnedTables)) {
      if (point) pinnedTables[id] = true;
    }
  }
  const displayMode = settings?.tableDisplayMode;
  const validDisplayMode: TableDisplayMode =
    displayMode === "headers" || displayMode === "keys" ? displayMode : "all";

  return {
    version: 1,
    name: typeof value.name === "string" ? value.name : "untitled.dbml",
    source: value.source, appliedSource: value.appliedSource, positions,
    settings: {
      visibilityZoom: percentage(settings?.visibilityZoom, DEFAULT_SETTINGS.visibilityZoom),
      jumpZoom: percentage(settings?.jumpZoom, DEFAULT_SETTINGS.jumpZoom),
      showNotes: typeof settings?.showNotes === "boolean" ? settings.showNotes : true,
      showMinimap: typeof settings?.showMinimap === "boolean" ? settings.showMinimap : true,
      relationshipNotation: settings?.relationshipNotation === "numeric" ? "numeric" : "crowsfoot",
      pinnedTables,
      showDetails: typeof settings?.showDetails === "boolean" ? settings.showDetails : true,
      tableDisplayMode: validDisplayMode,
      hideUnlinked: Boolean(settings?.hideUnlinked),
      showRemarksColumn: Boolean(settings?.showRemarksColumn),
      remarksTableWidth: typeof settings?.remarksTableWidth === "number" && settings.remarksTableWidth >= 360 ? settings.remarksTableWidth : undefined,
      remarksColumnWidth: typeof settings?.remarksColumnWidth === "number" && settings.remarksColumnWidth >= 100 ? settings.remarksColumnWidth : undefined,
      tableRemarksWidths: settings?.tableRemarksWidths && typeof settings.tableRemarksWidths === "object" ? settings.tableRemarksWidths : undefined,
    },
  };
}
