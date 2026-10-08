import dagre from "@dagrejs/dagre";
import { TABLE_WIDTH, tableHeight, type DiagramSchema, type Positions } from "./schema";

export function layoutSchema(
  schema: DiagramSchema,
  showNotes = true,
  pinnedTables: Record<string, boolean> = {},
  currentPositions: Positions = {}
): Positions {
  const graph = new dagre.graphlib.Graph();
  graph.setGraph({ rankdir: "LR", nodesep: 64, ranksep: 115, marginx: 48, marginy: 48 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const table of schema.tables) {
    graph.setNode(table.id, { width: TABLE_WIDTH, height: tableHeight(table, showNotes) });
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
    const position = graph.node(table.id);
    return [table.id, {
      x: position.x - TABLE_WIDTH / 2,
      y: position.y - tableHeight(table, showNotes) / 2,
    }];
  }));
}
