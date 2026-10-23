import dagre from "@dagrejs/dagre";
import {
  getTableWidth,
  tableHeight,
  isFieldForeignKey,
  resolveRemarksColumnWidth,
  calculateTableBaseWidth,
  getTableVisibleFields,
  type DiagramSchema,
  type Positions,
  type TableDisplayMode,
} from "./schema";

export function layoutSchema(
  schema: DiagramSchema,
  showNotes = true,
  pinnedTables: Record<string, boolean> = {},
  currentPositions: Positions = {},
  showRemarksColumn = false,
  remarksColumnWidth?: number,
  tableRemarksWidths?: Record<string, number>,
  displayMode: TableDisplayMode = "all",
  remarks: Record<string, string> = {}
): Positions {
  const graph = new dagre.graphlib.Graph();
  const nodesep = showRemarksColumn ? 88 : 64;
  const ranksep = showRemarksColumn ? 140 : 115;
  graph.setGraph({ rankdir: "LR", nodesep, ranksep, marginx: 48, marginy: 48 });
  graph.setDefaultEdgeLabel(() => ({}));

  const foreignKeyMap = new Map<string, string[]>();
  const connectedMap = new Map<string, string[]>();

  if (displayMode === "keys") {
    for (const rel of schema.relations) {
      for (const endpoint of [rel.source, rel.target]) {
        const fields = connectedMap.get(endpoint.tableId) ?? [];
        for (const f of endpoint.fieldNames) {
          if (!fields.includes(f)) fields.push(f);
        }
        connectedMap.set(endpoint.tableId, fields);
      }
    }
    for (const table of schema.tables) {
      const fks: string[] = [];
      for (const f of table.fields) {
        if (isFieldForeignKey(schema, table.id, f.name)) {
          fks.push(f.name);
        }
      }
      foreignKeyMap.set(table.id, fks);
    }
  }

  for (const table of schema.tables) {
    const tableVisibleFields = getTableVisibleFields(
      table,
      displayMode,
      foreignKeyMap.get(table.id) ?? [],
      connectedMap.get(table.id) ?? []
    );
    const colWidth = resolveRemarksColumnWidth(
      table.id,
      {
        remarksColumnWidth,
        tableRemarksWidths,
      },
      table,
      remarks,
      tableVisibleFields
    );
    const baseWidth = calculateTableBaseWidth(table, tableVisibleFields);
    const width = getTableWidth(showRemarksColumn, colWidth, baseWidth);
    const height = tableHeight(
      table,
      showNotes,
      displayMode,
      foreignKeyMap.get(table.id) ?? [],
      connectedMap.get(table.id) ?? [],
      showRemarksColumn,
      colWidth,
      remarks
    );
    graph.setNode(table.id, { width, height });
  }

  for (const relation of schema.relations) {
    // Parent tables appear to the left of their dependents.
    if (relation.source.tableId !== relation.target.tableId) {
      graph.setEdge(relation.target.tableId, relation.source.tableId);
    }
  }

  dagre.layout(graph);

  return Object.fromEntries(schema.tables.map((table) => {
    if (pinnedTables[table.id] && currentPositions[table.id]) {
      return [table.id, currentPositions[table.id]];
    }
    const position = graph.node(table.id) || { x: 0, y: 0 };
    const tableVisibleFields = getTableVisibleFields(
      table,
      displayMode,
      foreignKeyMap.get(table.id) ?? [],
      connectedMap.get(table.id) ?? []
    );
    const colWidth = resolveRemarksColumnWidth(
      table.id,
      {
        remarksColumnWidth,
        tableRemarksWidths,
      },
      table,
      remarks,
      tableVisibleFields
    );
    const baseWidth = calculateTableBaseWidth(table, tableVisibleFields);
    const width = getTableWidth(showRemarksColumn, colWidth, baseWidth);
    const height = tableHeight(
      table,
      showNotes,
      displayMode,
      foreignKeyMap.get(table.id) ?? [],
      connectedMap.get(table.id) ?? [],
      showRemarksColumn,
      colWidth,
      remarks
    );
    return [table.id, {
      x: position.x - width / 2,
      y: position.y - height / 2,
    }];
  }));
}
