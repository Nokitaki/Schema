"use client";

import { useCallback, useRef, useState, useEffect } from "react";
import { ArrowDownLeft, ArrowUpRight, Check, ChevronRight, GripHorizontal, KeyRound, Link2, MessageSquareText, Palette, RotateCcw, Table2, X, Pin, PinOff, Plus, Pencil, Trash2, AlertTriangle, Maximize2, Minimize2 } from "lucide-react";
import { cardinalityLabel, displayTableName, resolveCardinalityType, getFieldForeignKeys, type DiagramSchema, type SchemaRelation, type SchemaField } from "@/lib/schema";
import { FieldEditorForm } from "./field-editor-form";
import type { FieldInput, FieldRelationshipInput } from "@/lib/dbml-fields";

function getFieldInitialRelationship(
  schema: DiagramSchema,
  tableId: string,
  fieldName: string
): FieldRelationshipInput | null {
  const fks = getFieldForeignKeys(schema, tableId, fieldName);
  if (fks.length === 0) return null;
  const rel = schema.relations.find((r) =>
    (r.source.tableId === tableId && r.source.fieldNames.includes(fieldName)) ||
    (r.target.tableId === tableId && r.target.fieldNames.includes(fieldName))
  );
  let type: ">" | "<" | "-" | "<>" = ">";
  if (rel) {
    if (rel.source.cardinality === "*" && rel.target.cardinality === "*") {
      type = "<>";
    } else if (rel.source.cardinality === "1" && rel.target.cardinality === "1") {
      type = "-";
    } else if (rel.source.tableId === tableId && rel.source.cardinality === "1" && rel.target.cardinality === "*") {
      type = "<";
    } else {
      type = ">";
    }
  }
  return {
    type,
    targetTable: fks[0].targetTableName,
    targetField: fks[0].targetFieldName,
  };
}

const DEFAULT_CARD_WIDTH = 320;
const MIN_CARD_WIDTH = 280;
const EXPANDED_CARD_WIDTH = 540;

const PRESET_HEADER_COLORS = [
  "#b9ddd1", // Sage / Mint
  "#bdd1ee", // Soft Blue
  "#dccbed", // Lavender / Purple
  "#ecd6b3", // Peach / Warm Amber
  "#eac8c2", // Coral / Rose
  "#c9d8b5", // Olive / Light Green
  "#f1df99", // Pale Yellow
  "#cbd5ce", // Slate Grey
  "#2d5a49", // Forest Green (Dark)
  "#2b4c7e", // Navy (Dark)
  "#5e3a7a", // Plum (Dark)
  "#142320", // Deep Charcoal
];

interface DetailsCardProps {
  schema: DiagramSchema;
  selectedTable: string | null;
  selectedField: string | null;
  selectedRelation: string | null;
  position: { x: number; y: number } | null;
  onPositionChange: (pos: { x: number; y: number } | null) => void;
  onNavigate: (id: string, fieldName?: string) => void;
  onInspect: (id: string, field?: string) => void;
  onClear: () => void;
  onTableColorChange?: (tableId: string, color: string) => void;
  remarks?: Record<string, string>;
  canEditRemarks?: boolean;
  onRemarkChange?: (targetType: "table" | "field", targetName: string, text: string) => void;
  pinnedTables?: Record<string, boolean>;
  onTogglePin?: (tableId: string) => void;
  onAddField?: (tableId: string, field: FieldInput) => void;
  onUpdateField?: (tableId: string, oldFieldName: string, updatedField: FieldInput) => void;
  onDeleteField?: (tableId: string, fieldName: string) => void;
  isAddingFieldProp?: boolean;
  onSetIsAddingField?: (isAdding: boolean) => void;
}

export function DetailsCard(props: DetailsCardProps) {
  const {
    schema,
    selectedTable,
    selectedField,
    selectedRelation,
    position,
    onPositionChange,
    onNavigate,
    onInspect,
    onClear,
    onTableColorChange,
    remarks = {},
    canEditRemarks = false,
    onRemarkChange,
    pinnedTables,
    onTogglePin,
    onAddField,
    onUpdateField,
    onDeleteField,
    isAddingFieldProp,
    onSetIsAddingField,
  } = props;
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [editingRemark, setEditingRemark] = useState(false);
  const [remarkInput, setRemarkInput] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [cardWidth, setCardWidth] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_CARD_WIDTH;
    try {
      const saved = localStorage.getItem("schema:detailsCardWidth");
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= MIN_CARD_WIDTH && val <= 1400) {
          return val;
        }
      }
    } catch {}
    return DEFAULT_CARD_WIDTH;
  });
  const [localIsAddingField, setLocalIsAddingField] = useState(false);
  const [editingFieldItem, setEditingFieldItem] = useState<SchemaField | null>(null);
  const [deletingFieldItem, setDeletingFieldItem] = useState<SchemaField | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem("schema:detailsCardWidth", cardWidth.toString());
    } catch {}
  }, [cardWidth]);

  const isAddingField = isAddingFieldProp !== undefined ? isAddingFieldProp : localIsAddingField;
  const setIsAddingField = (val: boolean) => {
    setLocalIsAddingField(val);
    onSetIsAddingField?.(val);
  };

  useEffect(() => {
    // Reset temporary states on table/field selection change
    setEditingFieldItem(null);
    setDeletingFieldItem(null);
  }, [selectedTable, selectedField]);

  const resetPosition = useCallback(() => {
    setIsResetting(true);
    onPositionChange(null);
    setCardWidth(DEFAULT_CARD_WIDTH);
    setTimeout(() => setIsResetting(false), 240);
  }, [onPositionChange]);

  const toggleExpand = useCallback(() => {
    setCardWidth((curr) => (curr > DEFAULT_CARD_WIDTH ? DEFAULT_CARD_WIDTH : EXPANDED_CARD_WIDTH));
  }, []);

  const startResizeLeft = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (window.innerWidth <= 700) return;
    event.preventDefault();
    event.stopPropagation();

    const card = cardRef.current;
    if (!card) return;
    const container = card.parentElement;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const startWidth = card.offsetWidth;
    const startPointerX = event.clientX;
    const isDockedDefault = !position;
    const currentCardLeft = cardRect.left - containerRect.left;
    const cardRight = currentCardLeft + startWidth;

    setIsResizing(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startPointerX;
      const maxAllowedWidth = Math.max(MIN_CARD_WIDTH, containerRect.width - 28);

      if (isDockedDefault) {
        // Docked on right: dragging left (negative deltaX) increases width
        const nextWidth = Math.max(MIN_CARD_WIDTH, Math.min(maxAllowedWidth, startWidth - deltaX));
        setCardWidth(Math.round(nextWidth));
      } else {
        // Floating at custom (x, y): left edge moves, right edge stays anchored
        let nextLeft = currentCardLeft + deltaX;
        let nextWidth = cardRight - nextLeft;

        if (nextWidth < MIN_CARD_WIDTH) {
          nextWidth = MIN_CARD_WIDTH;
          nextLeft = cardRight - MIN_CARD_WIDTH;
        } else if (nextWidth > maxAllowedWidth) {
          nextWidth = maxAllowedWidth;
          nextLeft = cardRight - maxAllowedWidth;
        }

        nextLeft = Math.max(8, nextLeft);
        nextWidth = Math.min(nextWidth, cardRight - nextLeft);

        setCardWidth(Math.round(nextWidth));
        onPositionChange({ x: Math.round(nextLeft), y: position.y });
      }
    };

    const onPointerUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }, [position, onPositionChange]);

  const startResizeRight = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (window.innerWidth <= 700) return;
    event.preventDefault();
    event.stopPropagation();

    const card = cardRef.current;
    if (!card) return;
    const container = card.parentElement;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const startWidth = card.offsetWidth;
    const startPointerX = event.clientX;
    const isDockedDefault = !position;
    const currentCardLeft = cardRect.left - containerRect.left;

    setIsResizing(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startPointerX;

      if (isDockedDefault) {
        const maxAllowedWidth = Math.max(MIN_CARD_WIDTH, containerRect.width - 28);
        const nextWidth = Math.max(MIN_CARD_WIDTH, Math.min(maxAllowedWidth, startWidth - deltaX));
        setCardWidth(Math.round(nextWidth));
      } else {
        const maxAllowedWidth = Math.max(MIN_CARD_WIDTH, containerRect.width - currentCardLeft - 8);
        const nextWidth = Math.max(MIN_CARD_WIDTH, Math.min(maxAllowedWidth, startWidth + deltaX));
        setCardWidth(Math.round(nextWidth));
      }
    };

    const onPointerUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }, [position, onPositionChange]);

  const startDrag = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (window.innerWidth <= 700) return;
    const target = event.target as HTMLElement;
    if (target.closest("button") || target.closest(".details-card-resize-handle")) return;

    const card = cardRef.current;
    if (!card) return;
    const container = card.parentElement;
    if (!container) return;

    event.preventDefault();

    const containerRect = container.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();

    const currentX = cardRect.left - containerRect.left;
    const currentY = cardRect.top - containerRect.top;
    const startPointerX = event.clientX;
    const startPointerY = event.clientY;

    setIsDragging(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startPointerX;
      const dy = moveEvent.clientY - startPointerY;

      const currentCardWidth = card.offsetWidth;
      const maxX = Math.max(0, containerRect.width - currentCardWidth - 8);
      const maxY = Math.max(0, containerRect.height - 48);

      const nextX = Math.max(8, Math.min(maxX, currentX + dx));
      const nextY = Math.max(8, Math.min(maxY, currentY + dy));

      onPositionChange({ x: Math.round(nextX), y: Math.round(nextY) });
    };

    const onPointerUp = () => {
      setIsDragging(false);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }, [onPositionChange]);

  const table = schema.tables.find((item) => item.id === selectedTable);
  const field = table?.fields.find((item) => item.name === selectedField);
  const relation = schema.relations.find((item) => item.id === selectedRelation);
  const foreignKeys = (table && field) ? getFieldForeignKeys(schema, table.id, field.name) : [];

  if (!table && !relation) return null;

  const targetKey = field ? `${table?.name}.${field.name}` : table?.name;
  const currentRemark = targetKey ? remarks[targetKey] || "" : "";

  return (
    <aside
      ref={cardRef}
      className={`floating-details-card nodrag nopan ${isDragging ? "is-dragging" : ""} ${isResizing ? "is-resizing" : ""} ${isResetting ? "is-resetting" : ""}`}
      style={{
        width: `${cardWidth}px`,
        ...(position
          ? {
              top: `${position.y}px`,
              left: `${position.x}px`,
              right: "auto",
              bottom: "auto",
            }
          : {}),
      }}
      aria-label="Selection details"
    >
      <div
        className="details-card-resize-handle left"
        onPointerDown={startResizeLeft}
        onDoubleClick={toggleExpand}
        title="Drag to resize width (Double-click to expand/collapse)"
        aria-hidden="true"
      />
      <div
        className="details-card-resize-handle right"
        onPointerDown={startResizeRight}
        onDoubleClick={toggleExpand}
        title="Drag to resize width (Double-click to expand/collapse)"
        aria-hidden="true"
      />
      <div className="details-card-header" onPointerDown={startDrag}>
        <div className="details-header-title-group">
          <GripHorizontal size={13} className="details-drag-grip" aria-hidden="true" />
          <span className="details-card-eyebrow">
            {field ? "FIELD DETAILS" : relation ? "RELATIONSHIP" : "TABLE DETAILS"}
          </span>
        </div>
        <div className="details-header-actions">
          <button
            className="icon-button details-expand-btn"
            onClick={(event) => {
              event.stopPropagation();
              toggleExpand();
            }}
            aria-label={cardWidth > DEFAULT_CARD_WIDTH ? "Collapse to default width (320px)" : "Expand width (540px)"}
            title={cardWidth > DEFAULT_CARD_WIDTH ? "Collapse to default width (320px)" : "Expand width (540px)"}
          >
            {cardWidth > DEFAULT_CARD_WIDTH ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <button
            className="icon-button details-reset-btn"
            onClick={(event) => {
              event.stopPropagation();
              resetPosition();
            }}
            disabled={!position && cardWidth === DEFAULT_CARD_WIDTH}
            aria-label="Reset to upper right default position & width"
            title={position || cardWidth !== DEFAULT_CARD_WIDTH ? "Reset position & width (320px)" : "Default position & width (320px)"}
          >
            <RotateCcw size={13} />
          </button>
          <button
            className="icon-button details-close-btn"
            onClick={(event) => {
              event.stopPropagation();
              onClear();
            }}
            aria-label="Close details"
            title="Close details"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="details-card-body">
        {table && (
          <>
            <div className="details-title-row">
              <span className="details-color-indicator" style={{ background: table.color }} />
              <h2>{field ? field.name : displayTableName(table)}</h2>
              {field ? (
                <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "4px" }}>
                  <button
                    className="icon-button details-field-action-btn"
                    onClick={() => {
                      setEditingFieldItem(field);
                      setDeletingFieldItem(null);
                    }}
                    title="Edit field properties"
                    aria-label="Edit field properties"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    className="icon-button details-field-action-btn delete-action"
                    onClick={() => {
                      setDeletingFieldItem(field);
                      setEditingFieldItem(null);
                    }}
                    title="Delete field"
                    aria-label="Delete field"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ) : (
                <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "4px" }}>
                  {onTogglePin && (
                    <button
                      className={`icon-button details-pin-btn ${pinnedTables?.[table.id] ? "is-pinned" : ""}`}
                      onClick={() => onTogglePin(table.id)}
                      title={pinnedTables?.[table.id] ? "Position is pinned & locked (click to unpin)" : "Pin position & lock table"}
                      aria-label={pinnedTables?.[table.id] ? "Unpin table position" : "Pin table position"}
                    >
                      {pinnedTables?.[table.id] ? <PinOff size={14} /> : <Pin size={14} />}
                    </button>
                  )}
                  {onTableColorChange && (
                    <button
                      className="icon-button details-color-picker-trigger"
                      onClick={() => setShowColorPicker(!showColorPicker)}
                      title="Customize table header color"
                      aria-label="Customize table header color"
                      aria-expanded={showColorPicker}
                    >
                      <Palette size={14} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {!field && showColorPicker && onTableColorChange && (
              <div className="details-color-picker-section">
                <div className="details-color-picker-header">
                  <span>HEADER COLOR</span>
                  <div className="color-input-wrap">
                    <input
                      type="color"
                      value={table.color}
                      onChange={(e) => onTableColorChange(table.id, e.target.value)}
                      title="Choose custom color"
                      aria-label="Color picker input"
                    />
                    <code>{table.color.toUpperCase()}</code>
                  </div>
                </div>
                <div className="preset-colors-grid">
                  {PRESET_HEADER_COLORS.map((preset) => (
                    <button
                      key={preset}
                      className={`preset-color-swatch ${table.color.toLowerCase() === preset.toLowerCase() ? "is-selected" : ""}`}
                      style={{ background: preset }}
                      onClick={() => onTableColorChange(table.id, preset)}
                      title={preset}
                      aria-label={`Select color ${preset}`}
                    >
                      {table.color.toLowerCase() === preset.toLowerCase() && (
                        <Check size={11} className="swatch-check" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Field View: In-place Edit Form or Delete Confirmation */}
            {field && editingFieldItem && (
              <div className="details-form-container">
                <FieldEditorForm
                  tableName={table.name}
                  tableId={table.id}
                  initialField={field}
                  initialRelationship={getFieldInitialRelationship(schema, table.id, field.name)}
                  existingFieldNames={table.fields.map((f) => f.name)}
                  tables={schema.tables}
                  onSave={(updatedField) => {
                    onUpdateField?.(table.id, field.name, updatedField);
                    setEditingFieldItem(null);
                  }}
                  onCancel={() => setEditingFieldItem(null)}
                />
              </div>
            )}

            {field && deletingFieldItem && (
              <div className="field-delete-confirm">
                <div className="delete-confirm-text">
                  <AlertTriangle size={15} className="delete-alert-icon" />
                  <span>
                    Delete field <strong>{field.name}</strong> from <strong>{table.name}</strong>? Foreign keys referencing this field will also be removed.
                  </span>
                </div>
                <div className="delete-confirm-actions">
                  <button
                    type="button"
                    className="button secondary small"
                    onClick={() => setDeletingFieldItem(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="button danger small"
                    onClick={() => {
                      onDeleteField?.(table.id, field.name);
                      setDeletingFieldItem(null);
                    }}
                  >
                    <Trash2 size={12} />
                    <span>Delete Field</span>
                  </button>
                </div>
              </div>
            )}

            {(!field || (!editingFieldItem && !deletingFieldItem)) && (
              <>
                <div className="detail-meta">
                  {field ? (
                    <>
                      <code>{field.type}</code>
                      <span>in <strong>{table.name}</strong></span>
                    </>
                  ) : (
                    <>
                      <Table2 size={13} />
                      <span>{table.fields.length} fields</span>
                      <span>·</span>
                      <span>{table.schema}</span>
                    </>
                  )}
                </div>

                {field && (
                  <div className="field-badges">
                    {field.primaryKey && <span><KeyRound size={11} />Primary key</span>}
                    {foreignKeys.map((fk, idx) => (
                      <span
                        key={idx}
                        className="foreign-key-badge"
                        onClick={() => onNavigate(fk.targetTableId, fk.targetFieldName)}
                        title={`Foreign key referencing ${fk.targetTableName}.${fk.targetFieldName} (click to navigate)`}
                      >
                        <Link2 size={11} />Foreign key
                      </span>
                    ))}
                    {field.notNull && <span>Required</span>}
                    {field.unique && <span>Unique</span>}
                    {field.increment && <span>Auto increment</span>}
                  </div>
                )}

                {field?.defaultValue !== undefined && (
                  <p className="default-value">Default <code>{field.defaultValue}</code></p>
                )}

                <div className="detail-note">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <MessageSquareText size={13} />
                      {field ? "Field note" : "Table note"}
                    </span>
                    {canEditRemarks && !editingRemark && (
                      <button onClick={() => { setEditingRemark(true); setRemarkInput(currentRemark || (field ? field.note : table.note) || ""); }} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', padding: '2px', display: 'flex' }} title="Edit note">
                        <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                      </button>
                    )}
                  </div>
                  
                  {editingRemark ? (
                    <div style={{ marginTop: '8px' }}>
                      <textarea
                        autoFocus
                        value={remarkInput}
                        onChange={(e) => setRemarkInput(e.target.value)}
                        style={{ width: '100%', minHeight: '60px', padding: '8px', borderRadius: '4px', border: '1px solid var(--accent)', background: 'var(--surface)', color: 'var(--text)', fontSize: '13px', resize: 'vertical' }}
                        placeholder="Add your note here..."
                      />
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                        <button onClick={() => setEditingRemark(false)} style={{ background: 'none', border: '1px solid var(--border)', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', color: 'var(--text)' }}>Cancel</button>
                        <button onClick={() => { 
                          if (onRemarkChange && targetKey) onRemarkChange(field ? "field" : "table", targetKey, remarkInput);
                          setEditingRemark(false);
                        }} style={{ background: 'var(--accent)', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', color: 'white' }}>Save</button>
                      </div>
                    </div>
                  ) : (
                    <p>{currentRemark || (field ? field.note : table.note) || "No note yet."}</p>
                  )}
                </div>

                {/* Table View: Field Management Section */}
                {!field && (
                  <div className="table-fields-manager">
                    <div className="table-fields-header">
                      <div className="table-fields-header-left">
                        <span className="details-subtitle" style={{ margin: 0 }}>FIELDS</span>
                        <span className="fields-count-badge">{table.fields.length}</span>
                      </div>
                      {!isAddingField && !editingFieldItem && !deletingFieldItem && onAddField && (
                        <button
                          type="button"
                          className="add-field-trigger-btn"
                          onClick={() => {
                            setIsAddingField(true);
                            setEditingFieldItem(null);
                            setDeletingFieldItem(null);
                          }}
                          title="Add new field to this table"
                        >
                          <Plus size={12} />
                          <span>Add field</span>
                        </button>
                      )}
                    </div>

                    {isAddingField && onAddField && (
                      <div className="details-form-container">
                        <FieldEditorForm
                          tableName={table.name}
                          tableId={table.id}
                          existingFieldNames={table.fields.map((f) => f.name)}
                          tables={schema.tables}
                          onSave={(newField) => {
                            onAddField(table.id, newField);
                            setIsAddingField(false);
                          }}
                          onCancel={() => setIsAddingField(false)}
                        />
                      </div>
                    )}

                    {editingFieldItem && onUpdateField && (
                      <div className="details-form-container">
                        <FieldEditorForm
                          tableName={table.name}
                          tableId={table.id}
                          initialField={editingFieldItem}
                          initialRelationship={getFieldInitialRelationship(schema, table.id, editingFieldItem.name)}
                          existingFieldNames={table.fields.map((f) => f.name)}
                          tables={schema.tables}
                          onSave={(updatedField) => {
                            onUpdateField(table.id, editingFieldItem.name, updatedField);
                            setEditingFieldItem(null);
                          }}
                          onCancel={() => setEditingFieldItem(null)}
                        />
                      </div>
                    )}

                    {deletingFieldItem && onDeleteField && (
                      <div className="field-delete-confirm">
                        <div className="delete-confirm-text">
                          <AlertTriangle size={15} className="delete-alert-icon" />
                          <span>
                            Delete field <strong>{deletingFieldItem.name}</strong> from <strong>{table.name}</strong>? Foreign keys referencing this field will also be removed.
                          </span>
                        </div>
                        <div className="delete-confirm-actions">
                          <button
                            type="button"
                            className="button secondary small"
                            onClick={() => setDeletingFieldItem(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="button danger small"
                            onClick={() => {
                              onDeleteField(table.id, deletingFieldItem.name);
                              setDeletingFieldItem(null);
                            }}
                          >
                            <Trash2 size={12} />
                            <span>Delete Field</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {!isAddingField && !editingFieldItem && !deletingFieldItem && (
                      <div className="table-fields-list">
                        {table.fields.map((f) => {
                          const fFks = getFieldForeignKeys(schema, table.id, f.name);
                          const isFk = fFks.length > 0;
                          return (
                            <div
                              key={f.name}
                              className="table-field-row"
                              onClick={() => onInspect(table.id, f.name)}
                              title={isFk ? `Inspect ${f.name} (Foreign key referencing ${fFks.map((k) => `${k.targetTableName}.${k.targetFieldName}`).join(", ")})` : `Inspect ${f.name} (${f.type})`}
                            >
                              <div className="table-field-main">
                                <span className={`field-icon ${f.primaryKey ? "primary-key" : isFk ? "foreign-key" : ""}`}>
                                  {f.primaryKey ? <KeyRound size={11} /> : isFk ? <Link2 size={11} /> : <span className="field-dot" />}
                                </span>
                                <code>{f.name}</code>
                                {f.notNull && <span className="field-req-dot" title="Required">*</span>}
                                <span className="field-type-pill">{f.type}</span>
                              </div>
                            <div
                              className="table-field-actions"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {onUpdateField && (
                                <button
                                  type="button"
                                  className="table-field-action-btn"
                                  onClick={() => setEditingFieldItem(f)}
                                  title={`Edit ${f.name}`}
                                  aria-label={`Edit ${f.name}`}
                                >
                                  <Pencil size={11} />
                                </button>
                              )}
                              {onDeleteField && (
                                <button
                                  type="button"
                                  className="table-field-action-btn delete-btn"
                                  onClick={() => setDeletingFieldItem(f)}
                                  title={`Delete ${f.name}`}
                                  aria-label={`Delete ${f.name}`}
                                >
                                  <Trash2 size={11} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      </div>
                    )}
                  </div>
                )}

                {field && (
                  <button className="text-button" onClick={() => onInspect(table.id)}>
                    View {table.name} table details <ArrowUpRight size={13} />
                  </button>
                )}
              </>
            )}

            {schema.relations.filter((item) =>
              [item.source, item.target].some((endpoint) =>
                endpoint.tableId === table.id && (!field || endpoint.fieldNames.includes(field.name))
              )
            ).map((item) => (
              <RelationDestinations key={item.id} relation={item} schema={schema} onNavigate={onNavigate} currentTableId={table.id} />
            ))}
          </>
        )}

        {relation && (() => {
          const sourceTable = schema.tables.find((t) => t.id === relation.source.tableId);
          const targetTable = schema.tables.find((t) => t.id === relation.target.tableId);
          const sourceField = sourceTable?.fields.find((f) => f.name === relation.source.fieldNames[0]);
          const targetField = targetTable?.fields.find((f) => f.name === relation.target.fieldNames[0]);
          const sourceCard = resolveCardinalityType(relation.source.cardinality, sourceField?.notNull);
          const targetCard = resolveCardinalityType(relation.target.cardinality, targetField?.notNull);

          let displaySource = { table: sourceTable, field: sourceField, card: sourceCard, endpoint: relation.source };
          let displayTarget = { table: targetTable, field: targetField, card: targetCard, endpoint: relation.target };

          // Swap display order so Parent (One) is always on the left, Child (Many) is on the right
          if (sourceCard.startsWith("many") && targetCard.startsWith("one")) {
            const temp = displaySource;
            displaySource = displayTarget;
            displayTarget = temp;
          }

          return (
            <>
              <div className="relation-header-tags">
                <button
                  type="button"
                  className="relation-endpoint-badge"
                  onClick={() => onNavigate(displaySource.endpoint.tableId, displaySource.endpoint.fieldNames[0])}
                  title={`Jump to ${displaySource.table ? displayTableName(displaySource.table) : displaySource.endpoint.tableId}.${displaySource.endpoint.fieldNames[0] || ""}`}
                >
                  <code className="relation-table-code">{displaySource.table ? displayTableName(displaySource.table) : displaySource.endpoint.tableId}</code>
                  <span className="relation-field-name">
                    <span className="relation-field-dot" />
                    {displaySource.endpoint.fieldNames.join(", ")}
                  </span>
                </button>
                <span className="relation-flow-arrow" aria-hidden="true">→</span>
                <button
                  type="button"
                  className="relation-endpoint-badge"
                  onClick={() => onNavigate(displayTarget.endpoint.tableId, displayTarget.endpoint.fieldNames[0])}
                  title={`Jump to ${displayTarget.table ? displayTableName(displayTarget.table) : displayTarget.endpoint.tableId}.${displayTarget.endpoint.fieldNames[0] || ""}`}
                >
                  <code className="relation-table-code">{displayTarget.table ? displayTableName(displayTarget.table) : displayTarget.endpoint.tableId}</code>
                  <span className="relation-field-name">
                    <span className="relation-field-dot" />
                    {displayTarget.endpoint.fieldNames.join(", ")}
                  </span>
                </button>
              </div>
              <div className="detail-meta">
                <span>{cardinalityLabel(displaySource.card)}</span>
                <span>→</span>
                <span>{cardinalityLabel(displayTarget.card)}</span>
              </div>
              <RelationDestinations relation={relation} schema={schema} onNavigate={onNavigate} />
            </>
          );
        })()}
      </div>
    </aside>
  );
}

function RelationDestinations({
  relation,
  schema,
  onNavigate,
  currentTableId
}: {
  relation: SchemaRelation;
  schema: DiagramSchema;
  onNavigate: (id: string, fieldName?: string) => void;
  currentTableId?: string;
}) {
  const otherEndpoint = currentTableId
    ? (relation.source.tableId === currentTableId ? relation.target : relation.source)
    : relation.target;
  const otherTable = schema.tables.find((item) => item.id === otherEndpoint.tableId);
  const otherTableName = otherTable ? otherTable.name : (otherEndpoint.tableId.split("::")[1] || otherEndpoint.tableId);

  return (
    <div className="relation-destinations">
      <span className="details-subtitle">
        Connected: <code>{otherTableName}</code>
      </span>
      {[relation.source, relation.target].map((endpoint, index) => {
        const table = schema.tables.find((item) => item.id === endpoint.tableId);
        const primaryField = endpoint.fieldNames[0];
        return (
          <button
            key={index}
            onClick={() => onNavigate(endpoint.tableId, primaryField)}
            aria-label={`Jump to ${table?.name || endpoint.tableId}.${primaryField || ""}`}
            title={`Jump to ${table?.name || endpoint.tableId}.${primaryField || ""}`}
          >
            {index === 0 ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
            <span>
              <strong>{table ? displayTableName(table) : endpoint.tableId}</strong>
              <small>{endpoint.fieldNames.join(", ")}</small>
            </span>
            <ChevronRight size={13} />
          </button>
        );
      })}
    </div>
  );
}
