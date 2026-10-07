"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { applyNodeChanges, Background, BackgroundVariant, ConnectionMode, MiniMap, ReactFlow, useReactFlow, useViewport, type NodeChange, type ReactFlowInstance } from "@xyflow/react";
import { Focus, Minus, Plus, Scan, Table2 } from "lucide-react";
import { handleId, TABLE_WIDTH, displayTableName, resolveCardinalityType, type DiagramSchema, type Positions, type ViewerSettings } from "@/lib/schema";
import { TableNode, type TableFlowNode } from "./table-node";
import { RelationshipEdge, type RelationshipFlowEdge } from "./relationship-edge";

const nodeTypes = { table: TableNode };
const edgeTypes = { relationship: RelationshipEdge };
export type DiagramInstance = ReactFlowInstance<TableFlowNode, RelationshipFlowEdge>;
export const motionDuration = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420;

interface DiagramProps {
  schema: DiagramSchema;
  positions: Positions;
  settings: ViewerSettings;
  selectedTable: string | null;
  selectedRelation: string | null;
  onPositionsChange: (positions: Positions) => void;
  onInspect: (tableId: string, fieldName?: string) => void;
  onRelationSelect: (relationId: string) => void;
  onNavigate: (tableId: string) => void;
  onInit: (instance: DiagramInstance) => void;
  onClearSelection: () => void;
  onSettingsChange?: (settings: ViewerSettings) => void;
}

export function Diagram(props: DiagramProps) {
  const { schema, positions, settings, onInspect, onNavigate, onSettingsChange } = props;
  const connected = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const relation of schema.relations) {
      for (const endpoint of [relation.source, relation.target]) {
        const fields = map.get(endpoint.tableId) ?? new Set<string>();
        endpoint.fieldNames.forEach((field) => fields.add(field));
        map.set(endpoint.tableId, fields);
      }
    }
    return map;
  }, [schema]);
  const [nodes, setNodes] = useState<TableFlowNode[]>(() =>
    schema.tables.map((table) => ({
      id: table.id,
      type: "table",
      position: positions[table.id] ?? { x: 0, y: 0 },
      selected: table.id === props.selectedTable,
      dragHandle: ".table-card-header",
      ariaLabel: `${displayTableName(table)} table, ${table.fields.length} fields`,
      style: { width: TABLE_WIDTH },
      data: { table, connectedFields: [...(connected.get(table.id) ?? [])], showNotes: settings.showNotes, onInspect },
    }))
  );

  useEffect(() => {
    setNodes((currentNodes) => {
      const currentMap = new Map(currentNodes.map((n) => [n.id, n]));
      return schema.tables.map((table) => {
        const existing = currentMap.get(table.id);
        return {
          id: table.id,
          type: "table" as const,
          position: positions[table.id] ?? existing?.position ?? { x: 0, y: 0 },
          selected: table.id === props.selectedTable,
          dragHandle: ".table-card-header",
          ariaLabel: `${displayTableName(table)} table, ${table.fields.length} fields`,
          style: { width: TABLE_WIDTH },
          measured: existing?.measured,
          data: { table, connectedFields: [...(connected.get(table.id) ?? [])], showNotes: settings.showNotes, onInspect },
        };
      });
    });
  }, [schema, positions, props.selectedTable, connected, settings.showNotes, onInspect]);

  const edges: RelationshipFlowEdge[] = useMemo(() => schema.relations.flatMap((relation) => {
    const sourceTable = schema.tables.find((table) => table.id === relation.source.tableId);
    const targetTable = schema.tables.find((table) => table.id === relation.target.tableId);
    if (!sourceTable || !targetTable) return [];
    const self = sourceTable.id === targetTable.id;
    const sourceOnLeft = (positions[sourceTable.id]?.x ?? 0) < (positions[targetTable.id]?.x ?? 0);
    // A composite reference keeps one path per field pair, with a shared relationship inspector.
    return relation.source.fieldNames.map((fieldName, index) => {
      const sourceField = sourceTable.fields.find((f) => f.name === fieldName);
      const targetFieldName = relation.target.fieldNames[index];
      const targetField = targetTable.fields.find((f) => f.name === targetFieldName);
      const sourceCardinalityType = resolveCardinalityType(relation.source.cardinality, sourceField?.notNull);
      const targetCardinalityType = resolveCardinalityType(relation.target.cardinality, targetField?.notNull);

      return {
        id: `${relation.id}-${index}`,
        type: "relationship" as const,
        source: sourceTable.id,
        target: targetTable.id,
        sourceHandle: handleId(fieldName, self || sourceOnLeft ? "right" : "left"),
        targetHandle: handleId(targetFieldName, self || !sourceOnLeft ? "right" : "left"),
        selected: props.selectedRelation === relation.id,
        ariaLabel: `Relationship ${displayTableName(sourceTable)}.${fieldName} to ${displayTableName(targetTable)}.${targetFieldName}`,
        data: {
          relation,
          sourceName: displayTableName(sourceTable),
          targetName: displayTableName(targetTable),
          sourceCardinalityType,
          targetCardinalityType,
          relationshipNotation: settings.relationshipNotation,
          visibilityZoom: settings.visibilityZoom,
          jumpZoom: settings.jumpZoom,
          onNavigate,
          onJumpZoomChange: onSettingsChange ? (jumpZoom: number) => onSettingsChange({ ...settings, jumpZoom }) : undefined,
        },
      };
    });
  }), [schema, positions, props.selectedRelation, settings, onNavigate, onSettingsChange]);

  const onNodesChange = useCallback((changes: NodeChange<TableFlowNode>[]) => {
    setNodes((nds) => applyNodeChanges(changes, nds));
    const next = { ...positions };
    let changed = false;
    for (const change of changes) {
      if (change.type === "position" && change.position) { next[change.id] = change.position; changed = true; }
    }
    if (changed) props.onPositionsChange(next);
  }, [positions, props]);

  return <ReactFlow<TableFlowNode, RelationshipFlowEdge>
    nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
    onNodesChange={onNodesChange} onInit={props.onInit}
    onNodeClick={(_, node) => onInspect(node.id)}
    onEdgeClick={(_, edge) => edge.data && props.onRelationSelect(edge.data.relation.id)}
    onPaneClick={props.onClearSelection}
    connectionMode={ConnectionMode.Loose} nodesConnectable={false} edgesReconnectable={false}
    deleteKeyCode={null} minZoom={0.15} maxZoom={2} fitView fitViewOptions={{ padding: 0.18, maxZoom: 1 }}
    elevateEdgesOnSelect={false} onlyRenderVisibleElements={false}
    aria-label="Database diagram"
  >
    <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#cbd5ce" />
    {settings.showMinimap && schema.tables.length > 0 && <MiniMap nodeColor={(node) => (node.data as TableFlowNode["data"]).table.color} nodeStrokeColor="#aebbb5" nodeBorderRadius={3} maskColor="rgba(244,247,244,.7)" pannable zoomable ariaLabel="Diagram overview" position="bottom-right" />}
    <CanvasControls />
    {schema.tables.length === 0 && <div className="canvas-empty"><Table2 size={32} /><h2>A blank canvas, full of possibility.</h2><p>Import a DBML file or add a table in the editor.</p></div>}
  </ReactFlow>;
}

function CanvasControls() {
  const { zoom } = useViewport();
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow();
  return <div className="canvas-controls" aria-label="Diagram zoom controls">
    <button className="icon-button" onClick={() => zoomOut({ duration: motionDuration() })} aria-label="Zoom out" title="Zoom out"><Minus size={17} /></button>
    <label className="zoom-select"><span className="sr-only">Canvas zoom</span><select aria-label="Canvas zoom" value={Math.round(zoom * 100)} onChange={(event) => zoomTo(Number(event.target.value) / 100, { duration: motionDuration() })}>
      {[...new Set([15, 25, 50, 75, 100, 125, 150, 200, Math.round(zoom * 100)])].sort((a, b) => a - b).map((value) => <option key={value} value={value}>{value}%</option>)}
    </select></label>
    <button className="icon-button" onClick={() => zoomIn({ duration: motionDuration() })} aria-label="Zoom in" title="Zoom in"><Plus size={17} /></button>
    <span className="control-divider" />
    <button className="icon-button" onClick={() => fitView({ padding: 0.18, maxZoom: 1, duration: motionDuration() })} aria-label="Fit diagram" title="Fit diagram"><Scan size={17} /></button>
    <button className="icon-button actual-size" onClick={() => zoomTo(1, { duration: motionDuration() })} aria-label="Actual size" title="Actual size"><Focus size={17} /></button>
  </div>;
}
