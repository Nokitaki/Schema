"use client";

import { ArrowDownLeft, ArrowUpRight, ChevronRight, KeyRound, MessageSquareText, Table2, X } from "lucide-react";
import { cardinalityLabel, displayTableName, resolveCardinalityType, type DiagramSchema, type SchemaRelation } from "@/lib/schema";

interface DetailsCardProps {
  schema: DiagramSchema;
  selectedTable: string | null;
  selectedField: string | null;
  selectedRelation: string | null;
  onNavigate: (id: string) => void;
  onInspect: (id: string, field?: string) => void;
  onClear: () => void;
}

export function DetailsCard(props: DetailsCardProps) {
  const { schema, selectedTable, selectedField, selectedRelation, onNavigate, onInspect, onClear } = props;
  const table = schema.tables.find((item) => item.id === selectedTable);
  const field = table?.fields.find((item) => item.name === selectedField);
  const relation = schema.relations.find((item) => item.id === selectedRelation);

  if (!table && !relation) return null;

  return (
    <aside className="floating-details-card nodrag nopan" aria-label="Selection details">
      <div className="details-card-header">
        <span className="details-card-eyebrow">
          {field ? "FIELD DETAILS" : relation ? "RELATIONSHIP" : "TABLE DETAILS"}
        </span>
        <button className="icon-button details-close-btn" onClick={onClear} aria-label="Close details" title="Close details">
          <X size={15} />
        </button>
      </div>

      <div className="details-card-body">
        {table && (
          <>
            <div className="details-title-row">
              <span className="details-color-indicator" style={{ background: table.color }} />
              <h2>{field ? field.name : displayTableName(table)}</h2>
            </div>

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
