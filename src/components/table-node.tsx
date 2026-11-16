"use client";

import { memo, useMemo, useState, useRef, useCallback, useEffect } from "react";
import { Handle, Position, useReactFlow, useUpdateNodeInternals, type Node, type NodeProps } from "@xyflow/react";
import { KeyRound, Link2, MessageSquareText, MessageSquarePlus, Table2, Pin, PinOff, Plus, Trash2, Copy, Check, Pencil, X } from "lucide-react";
import {
  handleId,
  headerTextColor,
  getTableVisibleFields,
  TABLE_WIDTH,
  DEFAULT_REMARKS_COL_WIDTH,
  MIN_AUTO_REMARKS_COL_WIDTH,
  MIN_EDITING_REMARKS_COL_WIDTH,
  MAX_REMARKS_COL_WIDTH,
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
  onRemarkChange?: (targetType: "table" | "field", targetName: string, text: string) => void;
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
    onRemarkChange,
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

  const [editingFieldNote, setEditingFieldNote] = useState<string | null>(null);
  const [fieldNoteText, setFieldNoteText] = useState("");
  const [isEditingTableNote, setIsEditingTableNote] = useState(false);
  const [tableNoteText, setTableNoteText] = useState("");

  const currentTableNote = (remarks[table.name] || table.note || "").trim();

  const handleStartEditFieldNote = useCallback((fieldName: string, currentText: string) => {
    setEditingFieldNote(fieldName);
    setFieldNoteText(currentText);
  }, []);

  const handleSaveFieldNote = useCallback((fieldName: string) => {
    const targetKey = `${table.name}.${fieldName}`;
    onRemarkChange?.("field", targetKey, fieldNoteText.trim());
    setEditingFieldNote(null);
    setFieldNoteText("");
  }, [table.name, fieldNoteText, onRemarkChange]);

  const handleCancelFieldNote = useCallback(() => {
    setEditingFieldNote(null);
    setFieldNoteText("");
  }, []);

  const handleStartEditTableNote = useCallback(() => {
    setTableNoteText(currentTableNote);
    setIsEditingTableNote(true);
  }, [currentTableNote]);

  const handleSaveTableNote = useCallback(() => {
    onRemarkChange?.("table", table.name, tableNoteText.trim());
    setIsEditingTableNote(false);
    setTableNoteText("");
  }, [table.name, tableNoteText, onRemarkChange]);

  const handleCancelTableNote = useCallback(() => {
    setIsEditingTableNote(false);
    setTableNoteText("");
  }, []);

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

  const maxFieldNoteLen = useMemo(() => {
    let maxLen = 0;
    for (const f of visibleFields) {
      const targetKey = `${table.name}.${f.name}`;
      const text = (editingFieldNote === f.name ? fieldNoteText : (remarks[targetKey] || f.note || "")).trim();
      if (!text) continue;
      for (const line of text.split("\n")) {
        const len = line.trim().length;
        if (len > maxLen) maxLen = len;
      }
    }
    return maxLen;
  }, [visibleFields, table.name, editingFieldNote, fieldNoteText, remarks]);

  const activeRemarksWidth = useMemo(() => {
    if (dragWidth !== null) return dragWidth;

    // While editing a field note, ensure at least 200px so input and action buttons fit cleanly without squishing
    const minWidth = editingFieldNote !== null ? MIN_EDITING_REMARKS_COL_WIDTH : MIN_AUTO_REMARKS_COL_WIDTH;

    if (maxFieldNoteLen === 0 && !editingFieldNote) {
      return remarksColumnWidth ?? autoRemarksWidth;
    }
    const needed = Math.max(minWidth, Math.ceil(maxFieldNoteLen * 5.4 + 46));
    const base = remarksColumnWidth ?? autoRemarksWidth;
    return Math.min(MAX_REMARKS_COL_WIDTH, Math.max(base, needed));
  }, [dragWidth, remarksColumnWidth, autoRemarksWidth, maxFieldNoteLen, editingFieldNote]);

  const cardWidth = showRemarksColumn ? baseTableWidth + activeRemarksWidth : TABLE_WIDTH;

  useEffect(() => {
    try {
      updateNodeInternals(table.id);
    } catch {}
  }, [cardWidth, table.id, isEditingTableNote, showNotes, currentTableNote, updateNodeInternals]);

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


  return (
    <article
      className={`table-card ${selected ? "is-selected" : ""} ${isPinned ? "is-pinned" : ""} ${isHeadersOnly ? "headers-only" : ""} ${showRemarksColumn ? "show-remarks" : ""} ${isEditingTableNote ? "is-editing-table-note" : ""}`}
      style={{ width: cardWidth, minWidth: cardWidth }}
      aria-label={`${table.name} table`}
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
            {onRemarkChange && (
              <button
                type="button"
                className={`table-note-trigger-btn nodrag ${currentTableNote ? "has-note" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleStartEditTableNote();
                }}
                title={currentTableNote ? `Edit table note: "${currentTableNote}"` : `Add note to ${table.name}`}
                aria-label={currentTableNote ? `Edit table note` : `Add note to ${table.name}`}
              >
                {currentTableNote ? <MessageSquareText size={12} /> : <MessageSquarePlus size={12} />}
              </button>
            )}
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

      {/* Table-level Note / Inline Editor */}
      {isEditingTableNote ? (
        <div
          className="table-inline-note-editor nodrag nopan"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onKeyUp={(e) => e.stopPropagation()}
          onKeyPress={(e) => e.stopPropagation()}
        >
          <div className="table-inline-note-header">
            <MessageSquareText size={12} aria-hidden="true" />
            <span>Table Note</span>
          </div>
          <textarea
            autoFocus
            className="table-inline-note-textarea"
            value={tableNoteText}
            onChange={(e) => setTableNoteText(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSaveTableNote();
              } else if (e.key === "Escape") {
                e.preventDefault();
                handleCancelTableNote();
              }
            }}
            onKeyUp={(e) => e.stopPropagation()}
            onKeyPress={(e) => e.stopPropagation()}
            onInput={(e) => {
              const target = e.currentTarget;
              target.style.height = "auto";
              target.style.height = `${Math.min(220, Math.max(42, target.scrollHeight))}px`;
            }}
            placeholder="Add note for this table... (Enter to save, Shift+Enter for new line)"
            rows={2}
          />
          <div className="table-inline-note-actions">
            <button
              type="button"
              className="table-inline-note-btn cancel"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleCancelTableNote();
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleCancelTableNote();
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="table-inline-note-btn save"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleSaveTableNote();
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleSaveTableNote();
              }}
            >
              Save Note
            </button>
          </div>
        </div>
      ) : showNotes && !isHeadersOnly && currentTableNote ? (
        <div
          className="table-note nodrag"
          onClick={(event) => {
            event.stopPropagation();
            if (onRemarkChange) {
              handleStartEditTableNote();
            } else {
              onInspect(table.id);
            }
          }}
          title={onRemarkChange ? `Table note: "${currentTableNote}" (click to edit)` : `Read ${table.name} table note`}
          aria-label={`Table note: ${currentTableNote}`}
        >
          <MessageSquareText size={13} aria-hidden="true" />
          <span className="table-note-text">{currentTableNote}</span>
          {onRemarkChange && (
            <Pencil size={11} className="table-note-edit-icon" aria-hidden="true" />
          )}
        </div>
      ) : null}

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
                    if (editingFieldNote !== null) return;
                    const targetTag = (event.target as HTMLElement)?.tagName?.toLowerCase();
                    if (targetTag === "input" || targetTag === "textarea") return;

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
                      className={`field-remark-col ${onRemarkChange ? "is-editable" : ""}`}
                      style={{ width: activeRemarksWidth, minWidth: activeRemarksWidth, maxWidth: activeRemarksWidth }}
                      onClick={(e) => {
                        if (onRemarkChange && editingFieldNote !== field.name) {
                          e.stopPropagation();
                          handleStartEditFieldNote(field.name, remarkText);
                        }
                      }}
                      title={editingFieldNote === field.name ? undefined : onRemarkChange ? (remarkText ? `Note: "${remarkText}" (click to edit)` : "Click to add note") : remarkText}
                    >
                      {editingFieldNote === field.name ? (
                        <span
                          className="inline-note-editor nodrag nopan"
                          onClick={(e) => e.stopPropagation()}
                          onMouseDown={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}
                          onKeyUp={(e) => e.stopPropagation()}
                          onKeyPress={(e) => e.stopPropagation()}
                        >
                          <input
                            autoFocus
                            type="text"
                            className="inline-note-input"
                            value={fieldNoteText}
                            onChange={(e) => setFieldNoteText(e.target.value)}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSaveFieldNote(field.name);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                handleCancelFieldNote();
                              }
                            }}
                            onKeyUp={(e) => e.stopPropagation()}
                            onKeyPress={(e) => e.stopPropagation()}
                            onBlur={() => handleSaveFieldNote(field.name)}
                            placeholder="Add note..."
                          />
                          <button
                            type="button"
                            className="inline-note-btn save"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSaveFieldNote(field.name);
                            }}
                            title="Save note (Enter)"
                            aria-label="Save note"
                          >
                            <Check size={10} />
                          </button>
                          <button
                            type="button"
                            className="inline-note-btn cancel"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleCancelFieldNote();
                            }}
                            title="Cancel (Esc)"
                            aria-label="Cancel note"
                          >
                            <X size={10} />
                          </button>
                        </span>
                      ) : remarkText ? (
                        <span className={`remark-badge ${onRemarkChange ? "has-inline-edit" : ""}`} title={remarkText}>
                          <span className="remark-badge-text">{remarkText}</span>
                          {onRemarkChange && <Pencil size={9} className="remark-edit-icon" aria-hidden="true" />}
                        </span>
                      ) : (
                        <span className={`empty-remark ${onRemarkChange ? "has-inline-edit" : ""}`}>
                          <span className="empty-dash">—</span>
                          {onRemarkChange && (
                            <span className="add-note-hint">
                              <Plus size={8} /> Note
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  ) : (
                    editingFieldNote === field.name ? (
                      <span
                        className="inline-note-popover nodrag nopan"
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        onKeyUp={(e) => e.stopPropagation()}
                        onKeyPress={(e) => e.stopPropagation()}
                        style={{
                          width: `${Math.min(520, Math.max(160, Math.ceil(fieldNoteText.length * 6.8 + 60)))}px`,
                          maxWidth: "520px",
                        }}
                      >
                        <input
                          autoFocus
                          type="text"
                          className="inline-note-popover-input"
                          value={fieldNoteText}
                          onChange={(e) => setFieldNoteText(e.target.value)}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSaveFieldNote(field.name);
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              handleCancelFieldNote();
                            }
                          }}
                          onKeyUp={(e) => e.stopPropagation()}
                          onKeyPress={(e) => e.stopPropagation()}
                          onBlur={() => handleSaveFieldNote(field.name)}
                          placeholder="Add field note..."
                        />
                        <button
                          type="button"
                          className="inline-note-btn save"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleSaveFieldNote(field.name);
                          }}
                          title="Save note"
                          aria-label="Save note"
                        >
                          <Check size={10} />
                        </button>
                        <button
                          type="button"
                          className="inline-note-btn cancel"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleCancelFieldNote();
                          }}
                          title="Cancel"
                          aria-label="Cancel note"
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ) : remarkText ? (
                      <button
                        type="button"
                        className="field-note-icon-btn nodrag"
                        onClick={(e) => {
                          if (onRemarkChange) {
                            e.stopPropagation();
                            handleStartEditFieldNote(field.name, remarkText);
                          }
                        }}
                        title={onRemarkChange ? `Note: "${remarkText}" (click to edit)` : `Note: ${remarkText}`}
                        aria-label={`Note: ${remarkText}`}
                      >
                        <MessageSquareText className="field-note-icon" size={12} />
                      </button>
                    ) : onRemarkChange ? (
                      <button
                        type="button"
                        className="field-add-note-hover-btn nodrag"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartEditFieldNote(field.name, "");
                        }}
                        title={`Add note to ${field.name}`}
                        aria-label={`Add note to ${field.name}`}
                      >
                        <Plus size={10} />
                      </button>
                    ) : null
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
          {onStartAddField && !isKeysOnly && !isEditingTableNote && (
            <div
              className={`table-add-field-zone nodrag ${visibleFields.length === 0 ? "is-empty-table" : ""}`}
            >
              <div className="table-add-field-zone-inner">
                <button
                  type="button"
                  className="table-add-field-action"
                  onMouseDown={(event) => {
                    event.stopPropagation();
                    onStartAddField(table.id);
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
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
    </article>
  );
});
