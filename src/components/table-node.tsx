"use client";

import { memo, useMemo, useState, useRef, useCallback } from "react";
import { Handle, Position, useReactFlow, useUpdateNodeInternals, type Node, type NodeProps } from "@xyflow/react";
import { KeyRound, Link2, MessageSquareText, Table2, Pin, PinOff, Plus, Trash2, Copy, Check } from "lucide-react";
import {
  handleId,
  headerTextColor,
  getTableVisibleFields,
  TABLE_WIDTH,
  DEFAULT_REMARKS_COL_WIDTH,
  calculateAutoRemarksWidth,
  calculateTableBaseWidth,
  type SchemaTable,
  type TableDisplayMode,
} from "@/lib/schema";

export type TableNodeData = {
  table: SchemaTable;
  connectedFields: string[];
  foreignKeyFieldNames?: string[];
  highlightedFieldNames?: string[];
  showNotes: boolean;
  showRemarksColumn?: boolean;
  remarksColumnWidth?: number;
  onResizeRemarksColumn?: (tableId: string, width: number, isFinal?: boolean) => void;
  showDetails?: boolean;
  remarks?: Record<string, string>;
  onInspect: (tableId: string, fieldName?: string) => void;
  selectedField?: string | null;
  isPinned?: boolean;
  onTogglePin?: (tableId: string) => void;
  onDeleteTable?: (tableId: string) => void;
  onStartAddField?: (tableId: string) => void;
  displayMode?: TableDisplayMode;
};
export type TableFlowNode = Node<TableNodeData, "table">;

export const TableNode = memo(function TableNode({ data, selected }: NodeProps<TableFlowNode>) {
  const {
    table,
    connectedFields,
    foreignKeyFieldNames = [],
    highlightedFieldNames = [],
    showNotes,
    showRemarksColumn = false,
    remarksColumnWidth,
    onResizeRemarksColumn,
    showDetails = true,
    remarks = {},
    onInspect,
    selectedField,
    isPinned,
    onTogglePin,
    onDeleteTable,
    onStartAddField,
    displayMode = "all",
  } = data;

  const isHeadersOnly = displayMode === "headers";
  const isKeysOnly = displayMode === "keys";

  const reactFlow = useReactFlow();
  const updateNodeInternals = useUpdateNodeInternals();
  const getZoom = useCallback(() => {
    try {
      return reactFlow.getZoom() || 1;
    } catch {
      return 1;
    }
  }, [reactFlow]);

  const [copiedTable, setCopiedTable] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [dragWidth, setDragWidth] = useState<number | null>(null);

  const visibleFields = useMemo(
    () => getTableVisibleFields(table, displayMode, foreignKeyFieldNames, connectedFields),
    [table, displayMode, foreignKeyFieldNames, connectedFields]
  );

  const baseTableWidth = useMemo(
    () => calculateTableBaseWidth(table, visibleFields, showDetails),
    [table, visibleFields, showDetails]
  );

  const autoRemarksWidth = useMemo(
    () => calculateAutoRemarksWidth(table, remarks, visibleFields),
    [table, remarks, visibleFields]
  );

  const activeRemarksWidth = dragWidth ?? (remarksColumnWidth ?? autoRemarksWidth);
  const cardWidth = showRemarksColumn ? baseTableWidth + activeRemarksWidth : TABLE_WIDTH;

  const startXRef = useRef(0);
  const startWidthRef = useRef(0);

  const handleCopy = useCallback((text: string, type: "table" | "field") => {
    try {
      navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }

    if (type === "table") {
      setCopiedTable(true);
      setTimeout(() => setCopiedTable(false), 1500);
    } else {
      setCopiedField(text);
      setTimeout(() => setCopiedField(null), 1500);
    }
  }, []);

  const handleResizeMouseDown = useCallback((e: React.MouseEvent, edge: "left" | "right" = "right") => {
    e.stopPropagation();
    e.preventDefault();
    setIsResizing(true);
    startXRef.current = e.clientX;
    const currentW = activeRemarksWidth;
    startWidthRef.current = currentW;

    let latestW = currentW;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    let rafId: number | null = null;

    const onMouseMove = (moveEvent: MouseEvent) => {
      moveEvent.preventDefault();
      const clientX = moveEvent.clientX;

      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const zoom = getZoom();
        const deltaX = (clientX - startXRef.current) / zoom;
        const rawW = edge === "right"
          ? startWidthRef.current + deltaX
          : startWidthRef.current - deltaX;
        const newWidth = Math.max(80, Math.min(800, Math.round(rawW)));
        latestW = newWidth;
        setDragWidth(newWidth);
        try {
          updateNodeInternals(table.id);
        } catch {}
      });
    };

    const onMouseUp = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      setIsResizing(false);
      setDragWidth(null);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      try {
        updateNodeInternals(table.id);
      } catch {}
      if (onResizeRemarksColumn) {
        onResizeRemarksColumn(table.id, latestW, true);
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }, [table.id, activeRemarksWidth, onResizeRemarksColumn, getZoom, updateNodeInternals]);

  const [showAddField, setShowAddField] = useState(false);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseEnterLast = useCallback(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setShowAddField(true);
  }, []);

  const handleMouseEnterEarlier = useCallback(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setShowAddField(false);
  }, []);

  const handleMouseLeaveCard = useCallback(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
    }
    leaveTimerRef.current = setTimeout(() => {
      setShowAddField(false);
    }, 350);
  }, []);

  const handleMouseEnterAddFieldZone = useCallback(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setShowAddField(true);
  }, []);

  return (
    <article
      className={`table-card ${selected ? "is-selected" : ""} ${isPinned ? "is-pinned" : ""} ${isHeadersOnly ? "headers-only" : ""} ${showRemarksColumn ? "show-remarks" : ""}`}
      style={{ width: cardWidth, minWidth: cardWidth }}
      aria-label={`${table.name} table`}
      onMouseLeave={handleMouseLeaveCard}
    >
      <header className="table-card-header" style={{ background: table.color, color: headerTextColor(table.color) }}>
        <div className="table-header-row">
          <div className="table-title">
            <Table2 size={16} aria-hidden="true" />
            <strong title={table.name}>{table.name}</strong>
            {!showDetails && (
              <button
                type="button"
                className={`inline-copy-btn nodrag ${copiedTable ? "copied" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleCopy(table.name, "table");
                }}
                title={`Copy table name "${table.name}"`}
                aria-label={`Copy table name "${table.name}"`}
              >
                {copiedTable ? <Check size={11} /> : <Copy size={11} />}
              </button>
            )}
          </div>
          <div className="table-header-actions nodrag">
            {onTogglePin && (
              <button
                className={`table-pin-btn nodrag ${isPinned ? "is-pinned" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePin(table.id);
                }}
                title={isPinned ? "Position is pinned & locked (click to unpin)" : "Pin position & lock table"}
                aria-label={isPinned ? `Unpin ${table.name}` : `Pin ${table.name}`}
              >
                {isPinned ? <PinOff size={13} /> : <Pin size={13} />}
              </button>
            )}
            {onDeleteTable && (
              <button
                className="table-delete-btn nodrag"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteTable(table.id);
                }}
                title={`Delete table "${table.name}"`}
                aria-label={`Delete table ${table.name}`}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>
        <div className="table-subtitle">
          <span>{table.schema}</span>
          <span>{isKeysOnly ? `${visibleFields.length} keys` : `${table.fields.length} fields`}</span>
        </div>
      </header>

      {isHeadersOnly ? (
        <div
          className="collapsed-handles nodrag nopan"
          style={{ position: "absolute", top: "50%", left: 0, right: 0, height: 0, pointerEvents: "none" }}
        >
          {table.fields.map((field) => (
            <span
              key={field.name}
              style={{ position: "absolute", top: 0, left: 0, right: 0, height: 0, opacity: 0, pointerEvents: "none" }}
            >
              <Handle
                type="source"
                position={Position.Left}
                id={handleId(field.name, "left")}
                style={{ top: 0, opacity: 0, pointerEvents: "none" }}
                isConnectable={false}
              />
              <Handle
                type="source"
                position={Position.Right}
                id={handleId(field.name, "right")}
                style={{ top: 0, opacity: 0, pointerEvents: "none" }}
                isConnectable={false}
              />
            </span>
          ))}
        </div>
      ) : (
        <div className="table-fields">
          {showRemarksColumn && !isHeadersOnly && visibleFields.length > 0 && (
            <div className="table-fields-header">
              <span className="col-hdr-name">Field</span>
              <span className="col-hdr-type">Type</span>
              <span
                className="col-hdr-remark"
                style={{ width: activeRemarksWidth, minWidth: activeRemarksWidth, maxWidth: activeRemarksWidth }}
              >
                <div
                  className={`remarks-col-resizer-left nodrag nopan ${isResizing ? "is-resizing" : ""}`}
                  onMouseDown={(e) => handleResizeMouseDown(e, "left")}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    if (onResizeRemarksColumn) onResizeRemarksColumn(table.id, autoRemarksWidth, true);
                  }}
                  title="Drag to resize remarks column width (double-click to reset to auto width)"
                />
                <span className="col-hdr-remark-text" title={activeRemarksWidth <= 95 ? "Notes" : "Remark / Note"}>
                  {activeRemarksWidth <= 95 ? "Notes" : "Remark / Note"}
                </span>
                <div
                  className={`remarks-col-resizer nodrag nopan ${isResizing ? "is-resizing" : ""}`}
                  onMouseDown={(e) => handleResizeMouseDown(e, "right")}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    if (onResizeRemarksColumn) onResizeRemarksColumn(table.id, autoRemarksWidth, true);
                  }}
                  title="Drag to resize remarks column width (double-click to reset to auto width)"
                />
              </span>
            </div>
          )}
          {isKeysOnly && visibleFields.length === 0 && (
            <div className="no-keys-message">
              <span>No key fields</span>
            </div>
          )}
          {visibleFields.map((field, index) => {
            const connected = connectedFields.includes(field.name);
            const isFk = foreignKeyFieldNames.includes(field.name);
            const isDirectlySelected = selected && selectedField === field.name;
            const isLinkedHighlighted = !isDirectlySelected && highlightedFieldNames.includes(field.name);
            const isHighlighted = isDirectlySelected || isLinkedHighlighted;
            const isLastField = index === visibleFields.length - 1;

            const targetKey = `${table.name}.${field.name}`;
            const remarkText = (remarks[targetKey] || field.note || "").trim();

            return (
              <div
                className={`field-row ${isHighlighted ? "is-field-highlighted" : ""} ${isLinkedHighlighted ? "is-linked-row" : ""} ${isLastField ? "is-last-field" : ""}`}
                key={field.name}
                onMouseEnter={isLastField ? handleMouseEnterLast : handleMouseEnterEarlier}
              >
                <Handle
                  type="source"
                  position={Position.Left}
                  id={handleId(field.name, "left")}
                  className={connected ? "connected-port" : "quiet-port"}
                  isConnectable={false}
                />
                <div
                  role="button"
                  tabIndex={0}
                  className={`field-content nodrag ${isDirectlySelected ? "is-selected-field" : ""} ${isLinkedHighlighted ? "is-linked-highlighted" : ""}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onInspect(table.id, field.name);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.stopPropagation();
                      event.preventDefault();
                      onInspect(table.id, field.name);
                    }
                  }}
                  aria-label={`Inspect ${table.name}.${field.name}`}
                  title={`${field.name} (${field.type})${isFk ? " [FK]" : field.primaryKey ? " [PK]" : ""}${remarkText ? ` — ${remarkText}` : ""}`}
                >
                  <span className={`field-icon ${field.primaryKey ? "primary-key" : isFk ? "foreign-key" : ""}`}>
                    {field.primaryKey ? (
                      <KeyRound size={12} aria-label="Primary key" />
                    ) : isFk || connected ? (
                      <Link2 size={12} aria-label={isFk ? "Foreign key" : "Relationship"} />
                    ) : (
                      <span className="field-dot" />
                    )}
                  </span>
                  <span className="field-name">
                    <span className="field-name-text">{field.name}</span>
                    {field.notNull && <span className="required-marker" title="Required">*</span>}
                    {!showDetails && (
                      <button
                        type="button"
                        className={`inline-copy-btn nodrag ${copiedField === field.name ? "copied" : ""}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopy(field.name, "field");
                        }}
                        title={`Copy field name "${field.name}"`}
                        aria-label={`Copy field name "${field.name}"`}
                      >
                        {copiedField === field.name ? <Check size={10} /> : <Copy size={10} />}
                      </button>
                    )}
                  </span>
                  <span className="field-type">{field.type}</span>
                  {showRemarksColumn ? (
                    <span
                      className="field-remark-col"
                      style={{ width: activeRemarksWidth, minWidth: activeRemarksWidth, maxWidth: activeRemarksWidth }}
                    >
                      {remarkText ? (
                        <span className="remark-badge" title={remarkText}>
                          {remarkText}
                        </span>
                      ) : (
                        <span className="empty-remark">—</span>
                      )}
                    </span>
                  ) : (
                    remarkText ? <MessageSquareText className="field-note-icon" size={12} aria-label="Has note" /> : null
                  )}
                </div>
                <Handle
                  type="source"
                  position={Position.Right}
                  id={handleId(field.name, "right")}
                  className={connected ? "connected-port" : "quiet-port"}
                  isConnectable={false}
                />
              </div>
            );
          })}
          {onStartAddField && !isKeysOnly && (
            <div
              className={`table-add-field-zone nodrag ${showAddField || visibleFields.length === 0 ? "is-expanded" : ""} ${visibleFields.length === 0 ? "is-empty-table" : ""}`}
              onMouseEnter={handleMouseEnterAddFieldZone}
            >
              <div className="table-add-field-zone-inner">
                <button
                  type="button"
                  className="table-add-field-action"
                  onClick={(event) => {
                    event.stopPropagation();
                    setShowAddField(false);
                    onStartAddField(table.id);
                  }}
                  title={`Add new field to ${table.name}`}
                  aria-label={`Add new field to ${table.name}`}
                >
                  <Plus size={12} aria-hidden="true" />
                  <span>Add new field</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {showNotes && !isHeadersOnly && table.note && (
        <button
          className="table-note nodrag"
          onMouseEnter={handleMouseEnterEarlier}
          onClick={(event) => {
            event.stopPropagation();
            onInspect(table.id);
          }}
          aria-label={`Read ${table.name} table note`}
        >
          <MessageSquareText size={13} aria-hidden="true" />
          <span>{table.note}</span>
        </button>
      )}
    </article>
  );
});
