"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { applyNodeChanges, Background, BackgroundVariant, ConnectionMode, MiniMap, ReactFlow, useReactFlow, useViewport, type NodeChange, type ReactFlowInstance } from "@xyflow/react";
import { Focus, Minus, Plus, Scan, Table2 } from "lucide-react";
import {
  handleId,
  TABLE_WIDTH,
  getTableWidth,
  resolveRemarksColumnWidth,
  calculateTableBaseWidth,
  getTableVisibleFields,
  displayTableName,
  resolveCardinalityType,
  getLinkedTableIds,
  isFieldForeignKey,
  type DiagramSchema,
  type Positions,
  type ViewerSettings,
  type SchemaTable,
} from "@/lib/schema";
import { TableNode, type TableFlowNode } from "./table-node";
import { RelationshipEdge, type RelationshipFlowEdge } from "./relationship-edge";

const nodeTypes = { table: TableNode };
const edgeTypes = { relationship: RelationshipEdge };
export type DiagramInstance = ReactFlowInstance<TableFlowNode, RelationshipFlowEdge>;
export const motionDuration = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420;

export interface DiagramProps {
  schema: DiagramSchema;
  positions: Positions;
  settings: ViewerSettings;
  selectedTable: string | null;
  selectedField: string | null;
  selectedRelation: string | null;
  onPositionsChange: (positions: Positions) => void;
  onInspect: (tableId: string, fieldName?: string) => void;
  onRelationSelect: (relationId: string) => void;
  onNavigate: (tableId: string, fieldName?: string) => void;
  onInit: (instance: DiagramInstance) => void;
  onClearSelection: () => void;
  onSettingsChange?: (settings: ViewerSettings) => void;
  onTogglePin?: (tableId: string) => void;
  onDeleteTable?: (tableId: string) => void;
  onStartAddField?: (tableId: string) => void;
  onNodeDragStart?: () => void;
  onNodeDragStop?: (positions?: Positions) => void;
  remarks?: Record<string, string>;
  onResizeRemarksColumn?: (tableId: string, width: number, isFinal?: boolean) => void;
  onRemarkChange?: (targetType: "table" | "field", targetName: string, text: string) => void;
  showDetails?: boolean;
}

const EMPTY_STRING_ARRAY: string[] = [];

function areStringArraysEqual(a: string[], b: string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function areTableRemarksEqual(
  tableName: string,
  fields: SchemaTable["fields"],
  prevRemarks?: Record<string, string>,
  nextRemarks?: Record<string, string>
): boolean {
  if (prevRemarks === nextRemarks) return true;
  if (!prevRemarks && !nextRemarks) return true;
  if (!prevRemarks || !nextRemarks) return false;

  if ((prevRemarks[tableName] || "") !== (nextRemarks[tableName] || "")) {
    return false;
  }

  for (let i = 0; i < fields.length; i++) {
    const key = `${tableName}.${fields[i].name}`;
    if ((prevRemarks[key] || "") !== (nextRemarks[key] || "")) {
      return false;
    }
  }

  return true;
}

export function Diagram(props: DiagramProps) {
  const { schema, positions, settings, onInspect, onNavigate, onSettingsChange, onTogglePin, onDeleteTable, onStartAddField, onResizeRemarksColumn, onRemarkChange, showDetails = true, remarks = {} } = props;

  const connectedFieldsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const relation of schema.relations) {
      for (const endpoint of [relation.source, relation.target]) {
        const fields = map.get(endpoint.tableId) ?? [];
        for (const field of endpoint.fieldNames) {
          if (!fields.includes(field)) {
            fields.push(field);
          }
        }
        map.set(endpoint.tableId, fields);
      }
    }
    return map;
  }, [schema]);

  const linkedTableIds = useMemo(() => getLinkedTableIds(schema.relations), [schema.relations]);

  const visibleTables = useMemo(() => {
    if (!settings.hideUnlinked) return schema.tables;
    return schema.tables.filter((t) => linkedTableIds.has(t.id));
  }, [schema.tables, settings.hideUnlinked, linkedTableIds]);

  const foreignKeyFieldNames = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const table of schema.tables) {
      const fks: string[] = [];
      for (const f of table.fields) {
        if (isFieldForeignKey(schema, table.id, f.name)) {
          fks.push(f.name);
        }
      }
      map.set(table.id, fks);
    }
    return map;
  }, [schema]);

  const { activeRelationIds, highlightedFieldsByTable } = useMemo(() => {
    const relSet = new Set<string>();
    const fieldMap = new Map<string, string[]>();

    const addField = (tableId: string, fieldName: string) => {
      const existing = fieldMap.get(tableId) ?? [];
      if (!existing.includes(fieldName)) {
        fieldMap.set(tableId, [...existing, fieldName]);
      }
    };

    if (props.selectedRelation) {
      const rel = schema.relations.find((r) => r.id === props.selectedRelation);
      if (rel) {
        relSet.add(rel.id);
        for (const fn of rel.source.fieldNames) {
          addField(rel.source.tableId, fn);
        }
        for (const fn of rel.target.fieldNames) {
          addField(rel.target.tableId, fn);
        }
      }
    }

    if (props.selectedTable && props.selectedField) {
      const selTable = props.selectedTable;
      const selField = props.selectedField;

      addField(selTable, selField);

      for (const rel of schema.relations) {
        const isSource = rel.source.tableId === selTable && rel.source.fieldNames.includes(selField);
        const isTarget = rel.target.tableId === selTable && rel.target.fieldNames.includes(selField);

        if (isSource) {
          relSet.add(rel.id);
          const idx = rel.source.fieldNames.indexOf(selField);
          const targetFieldName = rel.target.fieldNames[idx] || rel.target.fieldNames[0];
          if (targetFieldName) {
            addField(rel.target.tableId, targetFieldName);
          }
        } else if (isTarget) {
          relSet.add(rel.id);
          const idx = rel.target.fieldNames.indexOf(selField);
          const sourceFieldName = rel.source.fieldNames[idx] || rel.source.fieldNames[0];
          if (sourceFieldName) {
            addField(rel.source.tableId, sourceFieldName);
          }
        }
      }
    }

    return { activeRelationIds: relSet, highlightedFieldsByTable: fieldMap };
  }, [schema.relations, props.selectedTable, props.selectedField, props.selectedRelation]);

  const createTableNode = useCallback(
    (table: SchemaTable, existing?: TableFlowNode): TableFlowNode => {
      const isPinned = Boolean(settings.pinnedTables?.[table.id]);
      const isSelected = table.id === props.selectedTable;
      const targetSelectedField = isSelected ? props.selectedField : null;
      const tableConnected = connectedFieldsMap.get(table.id) ?? EMPTY_STRING_ARRAY;
      const tableFks = foreignKeyFieldNames.get(table.id) ?? EMPTY_STRING_ARRAY;
      const tableHighlighted = highlightedFieldsByTable.get(table.id) ?? EMPTY_STRING_ARRAY;
      const targetPos = positions[table.id] ?? existing?.position ?? { x: 0, y: 0 };

      const tableVisibleFields = getTableVisibleFields(
        table,
        settings.tableDisplayMode ?? "all",
        tableFks,
        tableConnected
      );

      if (existing) {
        const prevData = existing.data;
        const posSame = existing.position.x === targetPos.x && existing.position.y === targetPos.y;
        const selectedSame = existing.selected === isSelected;
        const selectedFieldSame = prevData.selectedField === targetSelectedField;
        const pinnedSame = prevData.isPinned === isPinned && existing.draggable === !isPinned;
        const tableSame = prevData.table === table;
        const notesSame = prevData.showNotes === settings.showNotes;
        const displayModeSame = prevData.displayMode === (settings.tableDisplayMode ?? "all");
        const detailsSame = prevData.showDetails === showDetails;
        const remarksSame = areTableRemarksEqual(table.name, table.fields, prevData.remarks, props.remarks);
        const remarksColSame = prevData.showRemarksColumn === Boolean(settings.showRemarksColumn);
        const connectedSame = prevData.connectedFields === tableConnected;
        const fksSame = prevData.foreignKeyFieldNames === tableFks;
        const callbacksSame =
          prevData.onInspect === onInspect &&
          prevData.onResizeRemarksColumn === onResizeRemarksColumn &&
          prevData.onRemarkChange === onRemarkChange &&
          prevData.onTogglePin === onTogglePin &&
          prevData.onDeleteTable === onDeleteTable &&
          prevData.onStartAddField === onStartAddField;

        const prevHighlighted = prevData.highlightedFieldNames ?? EMPTY_STRING_ARRAY;
        const highlightedSame = areStringArraysEqual(prevHighlighted, tableHighlighted);

        if (
          posSame &&
          selectedSame &&
          selectedFieldSame &&
          pinnedSame &&
          tableSame &&
          notesSame &&
          displayModeSame &&
          detailsSame &&
          remarksSame &&
          remarksColSame &&
          connectedSame &&
          fksSame &&
          callbacksSame &&
          highlightedSame
        ) {
          const tableColWidth = resolveRemarksColumnWidth(
            table.id,
            settings,
            table,
            props.remarks,
            tableVisibleFields
          );
          if (prevData.remarksColumnWidth === tableColWidth) {
            return existing;
          }
        }
      }

      const tableColWidth = resolveRemarksColumnWidth(
        table.id,
        settings,
        table,
        props.remarks,
        tableVisibleFields
      );
      const baseWidth = calculateTableBaseWidth(table, tableVisibleFields, showDetails);
      const nodeWidth = getTableWidth(settings.showRemarksColumn, tableColWidth, baseWidth);
      return {
        id: table.id,
        type: "table" as const,
        position: targetPos,
        selected: isSelected,
        draggable: !isPinned,
        dragHandle: isPinned ? undefined : ".table-card-header",
        ariaLabel: `${displayTableName(table)} table, ${table.fields.length} fields`,
        style: { width: nodeWidth },
        data: {
          table,
          connectedFields: tableConnected,
          foreignKeyFieldNames: tableFks,
          highlightedFieldNames: tableHighlighted,
          showNotes: settings.showNotes,
          showRemarksColumn: Boolean(settings.showRemarksColumn),
          remarksColumnWidth: tableColWidth,
          onResizeRemarksColumn,
          onRemarkChange,
          showDetails,
          remarks: props.remarks,
          displayMode: settings.tableDisplayMode ?? "all",
          onInspect,
          selectedField: targetSelectedField,
          isPinned,
          onTogglePin,
          onDeleteTable,
          onStartAddField,
        },
      };
    },
    [
      settings,
      onResizeRemarksColumn,
      onRemarkChange,
      showDetails,
      props.remarks,
      positions,
      props.selectedTable,
      props.selectedField,
      connectedFieldsMap,
      foreignKeyFieldNames,
      highlightedFieldsByTable,
      onInspect,
      onTogglePin,
      onDeleteTable,
      onStartAddField,
    ]
  );

  const isDraggingRef = useRef(false);
  const currentPositionsRef = useRef<Positions>({ ...positions });

  useEffect(() => {
    currentPositionsRef.current = { ...positions };
  }, [positions]);

  const [nodes, setNodes] = useState<TableFlowNode[]>(() =>
    visibleTables.map((table) => createTableNode(table))
  );

  const [lastSyncedFn, setLastSyncedFn] = useState(() => createTableNode);
  const [lastVisibleTables, setLastVisibleTables] = useState(() => visibleTables);

  // Synchronously update nodes during render when dependencies change (so highlights and selections
  // are visible in the very first paint, without waiting for an asynchronous useEffect).
  if (
    !isDraggingRef.current &&
    (lastSyncedFn !== createTableNode || lastVisibleTables !== visibleTables)
  ) {
    setLastSyncedFn(() => createTableNode);
    setLastVisibleTables(visibleTables);
    const currentMap = new Map(nodes.map((n) => [n.id, n]));
    const nextNodes = visibleTables.map((table) => createTableNode(table, currentMap.get(table.id)));
    const hasChanges =
      nextNodes.length !== nodes.length || nextNodes.some((n, i) => n !== nodes[i]);
    if (hasChanges) {
      setNodes(nextNodes);
    }
  }

  useEffect(() => {
    if (isDraggingRef.current) return;
    setNodes((currentNodes) => {
      const currentMap = new Map(currentNodes.map((n) => [n.id, n]));
      const nextNodes = visibleTables.map((table) => createTableNode(table, currentMap.get(table.id)));
      const hasChanges =
        nextNodes.length !== currentNodes.length || nextNodes.some((n, i) => n !== currentNodes[i]);
      return hasChanges ? nextNodes : currentNodes;
    });
  }, [visibleTables, createTableNode]);

  const edges: RelationshipFlowEdge[] = useMemo(() => schema.relations.flatMap((relation) => {
    const sourceTable = schema.tables.find((table) => table.id === relation.source.tableId);
    const targetTable = schema.tables.find((table) => table.id === relation.target.tableId);
    if (!sourceTable || !targetTable) return [];
    const self = sourceTable.id === targetTable.id;
    const sourceOnLeft = (positions[sourceTable.id]?.x ?? 0) < (positions[targetTable.id]?.x ?? 0);
    const isRelationActive = activeRelationIds.has(relation.id);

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
        selected: props.selectedRelation === relation.id || isRelationActive,
        ariaLabel: `Relationship ${displayTableName(sourceTable)}.${fieldName} to ${displayTableName(targetTable)}.${targetFieldName}`,
        data: {
          relation,
          sourceName: displayTableName(sourceTable),
          targetName: displayTableName(targetTable),
          sourceFieldName: fieldName,
          targetFieldName: targetFieldName,
          sourceColor: sourceTable.color,
          targetColor: targetTable.color,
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
  }), [schema, positions, props.selectedRelation, activeRelationIds, settings, onNavigate, onSettingsChange]);

  const onNodesChange = useCallback((changes: NodeChange<TableFlowNode>[]) => {
    setNodes((nds) => applyNodeChanges(changes, nds));

    let hasNonDragPositionChange = false;
    for (const change of changes) {
      if (change.type === "position" && change.position) {
        currentPositionsRef.current[change.id] = change.position;
        if (change.dragging === false && !isDraggingRef.current) {
          hasNonDragPositionChange = true;
        }
      }
    }
    if (hasNonDragPositionChange) {
      props.onPositionsChange({ ...currentPositionsRef.current });
    }
  }, [props]);

  const handleNodeDragStart = useCallback(() => {
    isDraggingRef.current = true;
    props.onNodeDragStart?.();
  }, [props]);

  const handleNodeDragStop = useCallback((_: any, node: TableFlowNode, draggedNodes?: TableFlowNode[]) => {
    isDraggingRef.current = false;
    if (Array.isArray(draggedNodes) && draggedNodes.length > 0) {
      for (const n of draggedNodes) {
        if (n && n.position) {
          currentPositionsRef.current[n.id] = n.position;
        }
      }
    } else if (node && node.position) {
      currentPositionsRef.current[node.id] = node.position;
    }
    const finalPositions = { ...currentPositionsRef.current };
    props.onPositionsChange(finalPositions);
    props.onNodeDragStop?.(finalPositions);
  }, [props]);

  return <ReactFlow<TableFlowNode, RelationshipFlowEdge>
    nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
    onNodesChange={onNodesChange} onNodeDragStart={handleNodeDragStart} onNodeDragStop={handleNodeDragStop} onInit={props.onInit}
    onNodeClick={(_, node) => onInspect(node.id)}
    onEdgeClick={(_, edge) => edge.data && props.onRelationSelect(edge.data.relation.id)}
    onPaneClick={props.onClearSelection}
    connectionMode={ConnectionMode.Loose} nodesConnectable={false} edgesReconnectable={false}
    deleteKeyCode={null} minZoom={0.15} maxZoom={2} fitView fitViewOptions={{ padding: 0.18, maxZoom: 1 }}
    elevateEdgesOnSelect={false} onlyRenderVisibleElements={false}
    aria-label="Database diagram"
  >
    <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#cbd5ce" />
    {settings.showMinimap && visibleTables.length > 0 && <MiniMap nodeColor={(node) => (node.data as TableFlowNode["data"]).table.color} nodeStrokeColor="#aebbb5" nodeBorderRadius={3} maskColor="rgba(244,247,244,.7)" pannable zoomable ariaLabel="Diagram overview" position="bottom-right" />}
    <CanvasControls />
    {visibleTables.length === 0 && <div className="canvas-empty"><Table2 size={32} /><h2>{schema.tables.length > 0 ? "All tables are currently unlinked & hidden." : "A blank canvas, full of possibility."}</h2><p>{schema.tables.length > 0 ? "Click 'Unlinked hidden' on the toolbar to show all tables." : "Import a DBML file or add a table in the editor."}</p></div>}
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
