"use client";

import { memo, useMemo, useState } from "react";
import { ChevronRight, GitBranch, Plus, Search, Table2, Trash2, X } from "lucide-react";
import { displayTableName, type DiagramSchema } from "@/lib/schema";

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
  onAddTable?: () => void;
  onDeleteTable?: (id: string) => void;
}

export const Explorer = memo(function Explorer(props: ExplorerProps) {
  const [tab, setTab] = useState<"tables" | "relations">("tables");
  const [query, setQuery] = useState("");
  const table = props.schema.tables.find((item) => item.id === props.selectedTable);
  const relation = props.schema.relations.find((item) => item.id === props.selectedRelation);
  const lowerQuery = query.toLowerCase();

  const matches = useMemo(() => {
    if (!lowerQuery) return props.schema.tables;
    return props.schema.tables.filter(
      (item) =>
        displayTableName(item).toLowerCase().includes(lowerQuery) ||
        item.fields.some((field) => field.name.toLowerCase().includes(lowerQuery))
    );
  }, [props.schema.tables, lowerQuery]);

  const relations = useMemo(() => {
    if (!lowerQuery) return props.schema.relations;
    return props.schema.relations.filter((item) => {
      const source = props.schema.tables.find((table) => table.id === item.source.tableId);
      const target = props.schema.tables.find((table) => table.id === item.target.tableId);
      return `${source?.name} ${target?.name} ${item.name}`.toLowerCase().includes(lowerQuery);
    });
  }, [props.schema.tables, props.schema.relations, lowerQuery]);

  return <aside className="explorer" aria-label="Schema explorer">
    <div className="explorer-heading"><span>EXPLORER</span><button className="icon-button mobile-only" onClick={props.onClose} aria-label="Close explorer"><X size={17} /></button><span className="subtle-badge desktop-only">DBML</span></div>
    <div className="explorer-tabs" role="tablist" aria-label="Explorer view">
      <button id="tables-tab" role="tab" aria-selected={tab === "tables"} aria-controls="explorer-list" onClick={() => setTab("tables")}><Table2 size={14} />Tables<span>{props.schema.tables.length}</span></button>
      <button id="relations-tab" role="tab" aria-selected={tab === "relations"} aria-controls="explorer-list" onClick={() => setTab("relations")}><GitBranch size={14} />Links<span>{props.schema.relations.length}</span></button>
    </div>
    <label className="search-field"><Search size={15} /><input aria-label="Search tables and fields" placeholder={tab === "tables" ? "Find a table or field…" : "Find a relationship…"} value={query} onChange={(event) => setQuery(event.target.value)} />{query && <button onClick={() => setQuery("")} aria-label="Clear search"><X size={14} /></button>}</label>
    <div className="explorer-list" id="explorer-list" role="tabpanel" aria-labelledby={tab === "tables" ? "tables-tab" : "relations-tab"}>
      {tab === "tables" ? <>
        <div className="list-section-label">
          <div className="list-section-title-group">
            <span>DATABASE TABLES</span>
            {props.onAddTable && (
              <button
                className="explorer-add-table-btn"
                onClick={props.onAddTable}
                title="Create new table (visual creator)"
                aria-label="Create new table"
              >
                <Plus size={11} />
                <span>Table</span>
              </button>
            )}
          </div>
          <span className="list-section-count">{matches.length}</span>
        </div>
        {matches.map((item) => (
          <div className="table-list-item-wrapper" key={item.id}>
            <button
              className={`table-list-item ${table?.id === item.id ? "active" : ""}`}
              onClick={() => {
                props.onNavigate(item.id);
                props.onInspect(item.id);
              }}
              aria-label={`Go to ${displayTableName(item)}`}
            >
              <span className="table-color" style={{ background: item.color }} />
              <span className="table-list-name">{displayTableName(item)}</span>
              <span className="list-count">{item.fields.length}</span>
              <ChevronRight size={13} />
            </button>
            {props.onDeleteTable && (
              <button
                type="button"
                className="explorer-delete-table-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  props.onDeleteTable?.(item.id);
                }}
                title={`Delete table "${displayTableName(item)}"`}
                aria-label={`Delete table ${displayTableName(item)}`}
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
        ))}
        {matches.length === 0 && <p className="list-empty">{query ? "No tables match your search." : "Your tables will appear here."}</p>}
      </> : <>
        <div className="list-section-label">RELATIONSHIPS <span>{relations.length}</span></div>
        {relations.map((item) => <button key={item.id} className={`relation-list-item ${relation?.id === item.id ? "active" : ""}`} onClick={() => props.onRelationSelect(item.id)} aria-label={`Inspect relationship ${item.name}`}><GitBranch size={14} /><span>{props.schema.tables.find((table) => table.id === item.source.tableId)?.name}<small>{item.source.fieldNames.join(", ")} → {props.schema.tables.find((table) => table.id === item.target.tableId)?.name}</small></span><ChevronRight size={13} /></button>)}
        {relations.length === 0 && <p className="list-empty">{query ? "No links match your search." : "Add a Ref to connect your tables."}</p>}
      </>}
    </div>
    <div className="explorer-bottom"><span className="status-dot" />Your workspace. Your browser.</div>
  </aside>;
});
