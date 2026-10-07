"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, GitBranch, KeyRound, MessageSquareText, Search, Table2, X } from "lucide-react";
import { displayTableName, cardinalityLabel, resolveCardinalityType, type DiagramSchema, type SchemaRelation } from "@/lib/schema";

interface ExplorerProps {
  schema: DiagramSchema;
  selectedTable: string | null;
  selectedField: string | null;
  selectedRelation: string | null;
  onNavigate: (id: string) => void;
  onInspect: (id: string, field?: string) => void;
  onRelationSelect: (id: string) => void;
  onClear: () => void;
  onClose: () => void;
}

export function Explorer(props: ExplorerProps) {
  const [tab, setTab] = useState<"tables" | "relations">("tables");
  const [query, setQuery] = useState("");
  const table = props.schema.tables.find((item) => item.id === props.selectedTable);
  const field = table?.fields.find((item) => item.name === props.selectedField);
  const relation = props.schema.relations.find((item) => item.id === props.selectedRelation);
  const lowerQuery = query.toLowerCase();
  const matches = props.schema.tables.filter((item) => displayTableName(item).toLowerCase().includes(lowerQuery) || item.fields.some((field) => field.name.toLowerCase().includes(lowerQuery)));
  const relations = props.schema.relations.filter((item) => {
    const source = props.schema.tables.find((table) => table.id === item.source.tableId);
    const target = props.schema.tables.find((table) => table.id === item.target.tableId);
    return `${source?.name} ${target?.name} ${item.name}`.toLowerCase().includes(lowerQuery);
  });

  return <aside className="explorer" aria-label="Schema explorer">
    <div className="explorer-heading"><span>EXPLORER</span><button className="icon-button mobile-only" onClick={props.onClose} aria-label="Close explorer"><X size={17} /></button><span className="subtle-badge desktop-only">DBML</span></div>
    <div className="explorer-tabs" role="tablist" aria-label="Explorer view">
      <button id="tables-tab" role="tab" aria-selected={tab === "tables"} aria-controls="explorer-list" onClick={() => setTab("tables")}><Table2 size={14} />Tables<span>{props.schema.tables.length}</span></button>
      <button id="relations-tab" role="tab" aria-selected={tab === "relations"} aria-controls="explorer-list" onClick={() => setTab("relations")}><GitBranch size={14} />Links<span>{props.schema.relations.length}</span></button>
    </div>
    <label className="search-field"><Search size={15} /><input aria-label="Search tables and fields" placeholder={tab === "tables" ? "Find a table or field…" : "Find a relationship…"} value={query} onChange={(event) => setQuery(event.target.value)} />{query && <button onClick={() => setQuery("")} aria-label="Clear search"><X size={14} /></button>}</label>
    <div className="explorer-list" id="explorer-list" role="tabpanel" aria-labelledby={tab === "tables" ? "tables-tab" : "relations-tab"}>
      {tab === "tables" ? <>
        <div className="list-section-label">DATABASE TABLES <span>{matches.length}</span></div>
        {matches.map((item) => <button className={`table-list-item ${table?.id === item.id ? "active" : ""}`} key={item.id} onClick={() => props.onNavigate(item.id)} aria-label={`Go to ${displayTableName(item)}`}>
          <span className="table-color" style={{ background: item.color }} /><span className="table-list-name">{displayTableName(item)}</span><span className="list-count">{item.fields.length}</span><ChevronRight size={13} />
        </button>)}
        {matches.length === 0 && <p className="list-empty">{query ? "No tables match your search." : "Your tables will appear here."}</p>}
      </> : <>
        <div className="list-section-label">RELATIONSHIPS <span>{relations.length}</span></div>
        {relations.map((item) => <button key={item.id} className={`relation-list-item ${relation?.id === item.id ? "active" : ""}`} onClick={() => props.onRelationSelect(item.id)} aria-label={`Inspect relationship ${item.name}`}><GitBranch size={14} /><span>{props.schema.tables.find((table) => table.id === item.source.tableId)?.name}<small>{item.source.fieldNames.join(", ")} → {props.schema.tables.find((table) => table.id === item.target.tableId)?.name}</small></span><ChevronRight size={13} /></button>)}
        {relations.length === 0 && <p className="list-empty">{query ? "No links match your search." : "Add a Ref to connect your tables."}</p>}
      </>}
    </div>

    {(table || relation) ? <section className="inspector" aria-label="Selection details">
      <div className="inspector-heading"><span>{field ? "FIELD DETAILS" : relation ? "RELATIONSHIP" : "TABLE DETAILS"}</span><button className="icon-button" onClick={props.onClear} aria-label="Close details"><X size={15} /></button></div>
      {table && <>
        <h2>{field ? field.name : displayTableName(table)}</h2>
        <div className="detail-meta">{field ? <><code>{field.type}</code><span>in {table.name}</span></> : <><Table2 size={13} /><span>{table.fields.length} fields</span><span>·</span><span>{table.schema}</span></>}</div>
        {field && <div className="field-badges">{field.primaryKey && <span><KeyRound size={11} />Primary key</span>}{field.notNull && <span>Required</span>}{field.unique && <span>Unique</span>}{field.increment && <span>Auto increment</span>}</div>}
        {field?.defaultValue !== undefined && <p className="default-value">Default <code>{field.defaultValue}</code></p>}
        <div className="detail-note"><span><MessageSquareText size={13} />{field ? "Field note" : "Table note"}</span><p>{(field ? field.note : table.note) || "No note yet. Add one in the DBML editor."}</p></div>
        {field ? <button className="text-button" onClick={() => props.onInspect(table.id)}>View table details <ArrowUpRight size={13} /></button> : <div className="inspector-fields">{table.fields.filter((field) => field.note).map((field) => <button key={field.name} onClick={() => props.onInspect(table.id, field.name)}><MessageSquareText size={12} /><code>{field.name}</code><ChevronRight size={12} /></button>)}</div>}
        {props.schema.relations.filter((item) => [item.source, item.target].some((endpoint) => endpoint.tableId === table.id && (!field || endpoint.fieldNames.includes(field.name)))).map((item) => <RelationDestinations key={item.id} relation={item} {...props} />)}
      </>}
      {relation && (() => {
        const sourceTable = props.schema.tables.find((t) => t.id === relation.source.tableId);
        const targetTable = props.schema.tables.find((t) => t.id === relation.target.tableId);
        const sourceField = sourceTable?.fields.find((f) => f.name === relation.source.fieldNames[0]);
        const targetField = targetTable?.fields.find((f) => f.name === relation.target.fieldNames[0]);
        const sourceCard = resolveCardinalityType(relation.source.cardinality, sourceField?.notNull);
        const targetCard = resolveCardinalityType(relation.target.cardinality, targetField?.notNull);
        return <>
          <h2>{relation.name}</h2>
          <div className="detail-meta">
            <span>{cardinalityLabel(sourceCard)}</span>
            <span>→</span>
            <span>{cardinalityLabel(targetCard)}</span>
          </div>
          <RelationDestinations relation={relation} {...props} />
        </>;
      })()}
    </section> : <div className="explorer-tip"><span className="tip-icon"><MessageSquareText size={17} /></span><strong>There’s a story in your schema.</strong><p>Select a table or field to read its notes and explore its connections.</p></div>}
    <div className="explorer-bottom"><span className="status-dot" />Your workspace. Your browser.</div>
  </aside>;
}

function RelationDestinations({ relation, schema, onNavigate }: { relation: SchemaRelation; schema: DiagramSchema; onNavigate: (id: string) => void }) {
  return <div className="relation-destinations">{[relation.source, relation.target].map((endpoint, index) => {
    const table = schema.tables.find((table) => table.id === endpoint.tableId);
    return <button key={index} onClick={() => onNavigate(endpoint.tableId)} aria-label={`Navigate to ${table?.name}`} title={`Jump to ${table?.name}`}>
      {index === 0 ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}<span><strong>{table ? displayTableName(table) : endpoint.tableId}</strong><small>{endpoint.fieldNames.join(", ")}</small></span><ChevronRight size={13} />
    </button>;
  })}</div>;
}
