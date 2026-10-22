"use client";

import { memo, useMemo, useState, useRef, useCallback } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { KeyRound, Link2, MessageSquareText, Table2, Pin, PinOff, Plus, Trash2 } from "lucide-react";
import { handleId, headerTextColor, getTableVisibleFields, type SchemaTable, type TableDisplayMode } from "@/lib/schema";

export type TableNodeData = {
  table: SchemaTable;
  connectedFields: string[];
  foreignKeyFieldNames?: string[];
  highlightedFieldNames?: string[];
  showNotes: boolean;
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

  const visibleFields = useMemo(
    () => getTableVisibleFields(table, displayMode, foreignKeyFieldNames, connectedFields),
    [table, displayMode, foreignKeyFieldNames, connectedFields]
  );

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
      className={`table-card ${selected ? "is-selected" : ""} ${isPinned ? "is-pinned" : ""} ${isHeadersOnly ? "headers-only" : ""}`}
      aria-label={`${table.name} table`}
      onMouseLeave={handleMouseLeaveCard}
    >
      <header className="table-card-header" style={{ background: table.color, color: headerTextColor(table.color) }}>
        <div className="table-header-row">
          <div className="table-title">
            <Table2 size={16} aria-hidden="true" />
            <strong title={table.name}>{table.name}</strong>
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
                <button
                  className={`field-content nodrag ${isDirectlySelected ? "is-selected-field" : ""} ${isLinkedHighlighted ? "is-linked-highlighted" : ""}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onInspect(table.id, field.name);
                  }}
                  aria-label={`Inspect ${table.name}.${field.name}`}
                  title={`${field.type}${isFk ? " (Foreign Key)" : field.primaryKey ? " (Primary Key)" : ""}${field.note ? ` — ${field.note}` : ""}`}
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
                    {field.name}
                    {field.notNull && <span className="required-marker" title="Required">*</span>}
                  </span>
                  <span className="field-type">{field.type}</span>
                  {field.note && <MessageSquareText className="field-note-icon" size={12} aria-label="Has note" />}
                </button>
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
