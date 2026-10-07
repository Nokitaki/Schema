"use client";

import { useCallback, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Check, ChevronRight, GripHorizontal, KeyRound, MessageSquareText, Palette, RotateCcw, Table2, X } from "lucide-react";
import { cardinalityLabel, displayTableName, resolveCardinalityType, type DiagramSchema, type SchemaRelation } from "@/lib/schema";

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
  onNavigate: (id: string) => void;
  onInspect: (id: string, field?: string) => void;
  onClear: () => void;
  onTableColorChange?: (tableId: string, color: string) => void;
}

export function DetailsCard(props: DetailsCardProps) {
  const { schema, selectedTable, selectedField, selectedRelation, position, onPositionChange, onNavigate, onInspect, onClear, onTableColorChange } = props;
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);

  const resetPosition = useCallback(() => {
    setIsResetting(true);
    onPositionChange(null);
    setTimeout(() => setIsResetting(false), 240);
  }, [onPositionChange]);

  const startDrag = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (window.innerWidth <= 700) return;
    const target = event.target as HTMLElement;
    if (target.closest("button")) return;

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

      const cardWidth = card.offsetWidth;
      const maxX = Math.max(0, containerRect.width - cardWidth - 8);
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

  if (!table && !relation) return null;

  return (
    <aside
      ref={cardRef}
      className={`floating-details-card nodrag nopan ${isDragging ? "is-dragging" : ""} ${isResetting ? "is-resetting" : ""}`}
      style={
        position
          ? {
              top: `${position.y}px`,
              left: `${position.x}px`,
              right: "auto",
              bottom: "auto",
            }
          : undefined
      }
      aria-label="Selection details"
    >
      <div className="details-card-header" onPointerDown={startDrag}>
        <div className="details-header-title-group">
          <GripHorizontal size={13} className="details-drag-grip" aria-hidden="true" />
          <span className="details-card-eyebrow">
            {field ? "FIELD DETAILS" : relation ? "RELATIONSHIP" : "TABLE DETAILS"}
          </span>
        </div>
        <div className="details-header-actions">
          <button
            className="icon-button details-reset-btn"
            onClick={(event) => {
              event.stopPropagation();
              resetPosition();
            }}
            disabled={!position}
            aria-label="Reset to upper right default position"
            title={position ? "Reset position (upper right)" : "Default position (upper right)"}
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
              {!field && onTableColorChange && (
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
                {field.notNull && <span>Required</span>}
                {field.unique && <span>Unique</span>}
                {field.increment && <span>Auto increment</span>}
              </div>
            )}

            {field?.defaultValue !== undefined && (
              <p className="default-value">Default <code>{field.defaultValue}</code></p>
            )}

            <div className="detail-note">
              <span><MessageSquareText size={13} />{field ? "Field note" : "Table note"}</span>
              <p>{(field ? field.note : table.note) || "No note yet."}</p>
            </div>

            {field ? (
              <button className="text-button" onClick={() => onInspect(table.id)}>
                View {table.name} table details <ArrowUpRight size={13} />
              </button>
            ) : (
              table.fields.some((f) => f.note) && (
                <div className="details-fields-list">
                  <span className="details-subtitle">FIELDS WITH NOTES</span>
                  {table.fields.filter((f) => f.note).map((f) => (
                    <button key={f.name} onClick={() => onInspect(table.id, f.name)}>
                      <MessageSquareText size={12} />
                      <code>{f.name}</code>
                      <ChevronRight size={12} />
                    </button>
                  ))}
                </div>
              )
            )}

            {schema.relations.filter((item) =>
              [item.source, item.target].some((endpoint) =>
                endpoint.tableId === table.id && (!field || endpoint.fieldNames.includes(field.name))
              )
            ).map((item) => (
              <RelationDestinations key={item.id} relation={item} schema={schema} onNavigate={onNavigate} />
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

          return (
            <>
              <h2>{relation.name}</h2>
              <div className="detail-meta">
                <span>{cardinalityLabel(sourceCard)}</span>
                <span>→</span>
                <span>{cardinalityLabel(targetCard)}</span>
              </div>
              <RelationDestinations relation={relation} schema={schema} onNavigate={onNavigate} />
            </>
          );
        })()}
      </div>
    </aside>
  );
}

function RelationDestinations({ relation, schema, onNavigate }: { relation: SchemaRelation; schema: DiagramSchema; onNavigate: (id: string) => void }) {
  return (
    <div className="relation-destinations">
      <span className="details-subtitle">CONNECTED TABLES</span>
      {[relation.source, relation.target].map((endpoint, index) => {
        const table = schema.tables.find((item) => item.id === endpoint.tableId);
        return (
          <button key={index} onClick={() => onNavigate(endpoint.tableId)} aria-label={`Jump to ${table?.name}`} title={`Jump to ${table?.name}`}>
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
