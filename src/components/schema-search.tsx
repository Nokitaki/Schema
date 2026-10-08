"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, KeyRound, MessageSquareText, Search, Table2, X } from "lucide-react";
import { displayTableName, type DiagramSchema } from "@/lib/schema";

export type SearchItem =
  | {
      id: string;
      category: "table";
      tableId: string;
      tableName: string;
      schemaName?: string;
      fieldsCount: number;
    }
  | {
      id: string;
      category: "field";
      tableId: string;
      tableName: string;
      fieldName: string;
      fieldType: string;
      primaryKey?: boolean;
    }
  | {
      id: string;
      category: "note";
      tableId: string;
      tableName: string;
      fieldName?: string;
      noteSnippet: string;
      source: "table_note" | "field_note" | "remark";
    };

interface SchemaSearchProps {
  isOpen: boolean;
  onClose: () => void;
  schema: DiagramSchema;
  remarks?: Record<string, string>;
  onNavigate: (tableId: string, fieldName?: string) => void;
}

function escapeRegex(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const escaped = escapeRegex(query.trim());
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return (
    <>
      {parts.map((part, index) =>
        part.toLowerCase() === query.trim().toLowerCase() ? (
          <mark key={index} className="search-highlight-mark">
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
}

function extractSnippet(text: string, query: string, maxLength = 80) {
  const lower = text.toLowerCase();
  const qLower = query.toLowerCase();
  const idx = lower.indexOf(qLower);
  if (idx === -1) {
    return text.length > maxLength ? text.slice(0, maxLength) + "…" : text;
  }
  const start = Math.max(0, idx - 25);
  const end = Math.min(text.length, idx + query.length + 35);
  let snippet = text.slice(start, end);
  if (start > 0) snippet = "…" + snippet;
  if (end < text.length) snippet = snippet + "…";
  return snippet;
}

export function SchemaSearch({ isOpen, onClose, schema, remarks = {}, onNavigate }: SchemaSearchProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "tables" | "fields" | "notes">("all");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const resultsListRef = useRef<HTMLDivElement | null>(null);

  // Auto-focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 50);
    }
  }, [isOpen]);

  const { tableMatches, fieldMatches, noteMatches } = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return { tableMatches: [], fieldMatches: [], noteMatches: [] };
    }

    const tMatches: SearchItem[] = [];
    const fMatches: SearchItem[] = [];
    const nMatches: SearchItem[] = [];

    // Search tables
    for (const table of schema.tables) {
      const nameMatch = table.name.toLowerCase().includes(q);
      const schemaMatch = table.schema ? table.schema.toLowerCase().includes(q) : false;
      if (nameMatch || schemaMatch) {
        tMatches.push({
          id: `t-${table.id}`,
          category: "table",
          tableId: table.id,
          tableName: table.name,
          schemaName: table.schema,
          fieldsCount: table.fields.length,
        });
      }

      // Search fields
      for (const field of table.fields) {
        if (field.name.toLowerCase().includes(q)) {
          fMatches.push({
            id: `f-${table.id}-${field.name}`,
            category: "field",
            tableId: table.id,
            tableName: table.name,
            fieldName: field.name,
            fieldType: field.type,
            primaryKey: field.primaryKey,
          });
        }
      }

      // Search table notes
      if (table.note && table.note.toLowerCase().includes(q)) {
        nMatches.push({
          id: `nt-${table.id}`,
          category: "note",
          tableId: table.id,
          tableName: table.name,
          noteSnippet: extractSnippet(table.note, q),
          source: "table_note",
        });
      }

      // Search field notes
      for (const field of table.fields) {
        if (field.note && field.note.toLowerCase().includes(q)) {
          nMatches.push({
            id: `nf-${table.id}-${field.name}`,
            category: "note",
            tableId: table.id,
            tableName: table.name,
            fieldName: field.name,
            noteSnippet: extractSnippet(field.note, q),
            source: "field_note",
          });
        }
      }
    }

    // Search remarks
    for (const [key, text] of Object.entries(remarks)) {
      if (!text || !text.toLowerCase().includes(q)) continue;
      const parts = key.split(".");
      if (parts.length === 1) {
        const table = schema.tables.find((t) => t.name === parts[0]);
        if (table) {
          // Avoid duplicate if identical to DBML table.note
          if (table.note && table.note.toLowerCase().includes(q) && table.note === text) continue;
          nMatches.push({
            id: `rem-t-${table.id}`,
            category: "note",
            tableId: table.id,
            tableName: table.name,
            noteSnippet: extractSnippet(text, q),
            source: "remark",
          });
        }
      } else if (parts.length >= 2) {
        const [tableName, fieldName] = parts;
        const table = schema.tables.find((t) => t.name === tableName);
        if (table) {
          const field = table.fields.find((f) => f.name === fieldName);
          if (field?.note && field.note.toLowerCase().includes(q) && field.note === text) continue;
          nMatches.push({
            id: `rem-f-${table.id}-${fieldName}`,
            category: "note",
            tableId: table.id,
            tableName: table.name,
            fieldName,
            noteSnippet: extractSnippet(text, q),
            source: "remark",
          });
        }
      }
    }

    return { tableMatches: tMatches, fieldMatches: fMatches, noteMatches: nMatches };
  }, [query, schema, remarks]);

  const visibleItems = useMemo(() => {
    if (filter === "tables") return tableMatches;
    if (filter === "fields") return fieldMatches;
    if (filter === "notes") return noteMatches;
    return [...tableMatches, ...fieldMatches, ...noteMatches];
  }, [filter, tableMatches, fieldMatches, noteMatches]);

  const totalMatchesCount = tableMatches.length + fieldMatches.length + noteMatches.length;

  // Keep selection bounded
  useEffect(() => {
    setSelectedIndex((prev) => {
      if (visibleItems.length === 0) return 0;
      return Math.min(prev, visibleItems.length - 1);
    });
  }, [visibleItems.length]);

  const handleSelect = (item: SearchItem) => {
    if (item.category === "table") {
      onNavigate(item.tableId);
    } else if (item.category === "field") {
      onNavigate(item.tableId, item.fieldName);
    } else if (item.category === "note") {
      onNavigate(item.tableId, item.fieldName);
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (visibleItems.length ? (prev + 1) % visibleItems.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (visibleItems.length ? (prev - 1 + visibleItems.length) % visibleItems.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (visibleItems[selectedIndex]) {
        handleSelect(visibleItems[selectedIndex]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="schema-search-overlay" onClick={onClose}>
      <div className="schema-search-modal" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        {/* Search Input Bar */}
        <div className="schema-search-bar">
          <Search size={17} className="schema-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="schema-search-input"
            placeholder="Search table name, field name, or notes contain:..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            aria-label="Search schema"
          />
          {query && (
            <button
              className="schema-search-clear-btn"
              onClick={() => {
                setQuery("");
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              aria-label="Clear query"
              title="Clear text"
            >
              Clear
            </button>
          )}
          <button
            className="schema-search-close-btn"
            onClick={onClose}
            aria-label="Close search (Esc)"
            title="Close (Esc)"
          >
            <X size={17} />
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="schema-search-filters">
          <button
            className={`schema-filter-pill ${filter === "all" ? "active" : ""}`}
            onClick={() => setFilter("all")}
          >
            All <span className="filter-count">{totalMatchesCount}</span>
          </button>
          <button
            className={`schema-filter-pill ${filter === "tables" ? "active" : ""}`}
            onClick={() => setFilter("tables")}
          >
            Tables <span className="filter-count">{tableMatches.length}</span>
          </button>
          <button
            className={`schema-filter-pill ${filter === "fields" ? "active" : ""}`}
            onClick={() => setFilter("fields")}
          >
            Fields <span className="filter-count">{fieldMatches.length}</span>
          </button>
          <button
            className={`schema-filter-pill ${filter === "notes" ? "active" : ""}`}
            onClick={() => setFilter("notes")}
          >
            Notes contain <span className="filter-count">{noteMatches.length}</span>
          </button>
        </div>

        {/* Results Body */}
        <div className="schema-search-results" ref={resultsListRef}>
          {query.trim() === "" ? (
            <div className="schema-search-empty-prompt">
              <p>Type to search by table name, field name, or notes content.</p>
              <div className="search-keyboard-hints">
                <span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span>
                <span><kbd>↵</kbd> Jump to field / table</span>
                <span><kbd>Esc</kbd> Close</span>
              </div>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="schema-search-no-results">
              <p>No results found for &ldquo;{query}&rdquo;</p>
              <small>Try searching with another keyword or change filter.</small>
            </div>
          ) : (
            <div className="schema-search-list" role="listbox">
              {visibleItems.map((item, index) => {
                const isSelected = index === selectedIndex;
                return (
                  <div
                    key={item.id}
                    className={`schema-search-item ${isSelected ? "is-active" : ""}`}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(item)}
                    onMouseEnter={() => setSelectedIndex(index)}
                  >
                    {item.category === "table" && (
                      <>
                        <div className="search-item-badge table-badge">
                          <Table2 size={13} />
                          <span>TABLE</span>
                        </div>
                        <div className="search-item-main">
                          <strong className="search-item-title">
                            <HighlightText text={item.tableName} query={query} />
                          </strong>
                          {item.schemaName && <span className="search-item-sub">schema: {item.schemaName}</span>}
                        </div>
                        <span className="search-item-meta">{item.fieldsCount} fields</span>
                      </>
                    )}

                    {item.category === "field" && (
                      <>
                        <div className="search-item-badge field-badge">
                          {item.primaryKey ? <KeyRound size={13} /> : <span className="badge-dot" />}
                          <span>FIELD</span>
                        </div>
                        <div className="search-item-main">
                          <div className="search-item-title">
                            <span className="search-table-prefix">{item.tableName}</span>
                            <span className="search-prefix-sep">.</span>
                            <strong>
                              <HighlightText text={item.fieldName} query={query} />
                            </strong>
                          </div>
                        </div>
                        <span className="search-item-type">{item.fieldType}</span>
                      </>
                    )}

                    {item.category === "note" && (
                      <>
                        <div className="search-item-badge note-badge">
                          <MessageSquareText size={13} />
                          <span>NOTE</span>
                        </div>
                        <div className="search-item-main">
                          <div className="search-item-title">
                            <span className="search-table-prefix">{item.tableName}</span>
                            {item.fieldName && (
                              <>
                                <span className="search-prefix-sep">.</span>
                                <strong>{item.fieldName}</strong>
                              </>
                            )}
                          </div>
                          <div className="search-item-snippet">
                            &ldquo;<HighlightText text={item.noteSnippet} query={query} />&rdquo;
                          </div>
                        </div>
                        <span className="search-item-meta">
                          {item.source === "remark" ? "Remark" : item.fieldName ? "Field note" : "Table note"}
                        </span>
                      </>
                    )}

                    <div className="search-item-action">
                      <CornerDownLeft size={13} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="schema-search-footer">
          <span>{schema.tables.length} tables · {schema.relations.length} relations</span>
          <div className="footer-keys">
            <span><kbd>Enter</kbd> to jump</span>
            <span><kbd>Esc</kbd> or <kbd>✕</kbd> to close</span>
          </div>
        </div>
      </div>
    </div>
  );
}
