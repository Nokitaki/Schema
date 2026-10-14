"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  Filter,
  Download,
  Copy,
  Check,
  ExternalLink,
  Table as TableIcon,
  Columns,
  Key,
  Link2,
  FileSpreadsheet,
  FileJson,
  FileText,
  Sparkles,
  ArrowRight,
  Database,
  Layers,
  Info,
} from "lucide-react";
import type { DiagramSchema, SchemaTable, SchemaField, SchemaRelation } from "@/lib/schema";

interface DataDictionaryProps {
  schema: DiagramSchema;
  schemaName?: string;
  onNavigateToTable?: (tableId: string, fieldName?: string) => void;
}

interface ColumnRow {
  tableId: string;
  tableName: string;
  tableColor: string;
  columnName: string;
  columnType: string;
  isPk: boolean;
  isFk: boolean;
  fkTarget?: { table: string; field: string };
  isNotNull: boolean;
  isUnique: boolean;
  isIncrement: boolean;
  defaultValue?: string;
  note: string;
}

export function DataDictionary({
  schema,
  schemaName = "Current Schema",
  onNavigateToTable,
}: DataDictionaryProps) {
  const [activeTab, setActiveTab] = useState<"columns" | "tables">("columns");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTableFilter, setSelectedTableFilter] = useState<string>("ALL");
  const [flagFilter, setFlagFilter] = useState<"ALL" | "PK" | "FK" | "REQ" | "NOTES">("ALL");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);

  // Helper to copy text with feedback
  const handleCopy = (text: string, id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 1800);
  };

  // Build FK mapping lookup: `${tableId}.${fieldName}` -> { table: targetTableName, field: targetFieldName }
  const fkLookup = useMemo(() => {
    const map = new Map<string, { table: string; field: string }>();
    for (const rel of schema.relations) {
      const sourceTable = schema.tables.find((t) => t.id === rel.source.tableId);
      const targetTable = schema.tables.find((t) => t.id === rel.target.tableId);

      const sourceTableName = sourceTable ? sourceTable.name : rel.source.tableId;
      const targetTableName = targetTable ? targetTable.name : rel.target.tableId;

      // Source fields link to target
      rel.source.fieldNames.forEach((srcField, i) => {
        const tgtField = rel.target.fieldNames[i] || rel.target.fieldNames[0] || "id";
        map.set(`${rel.source.tableId}.${srcField}`, { table: targetTableName, field: tgtField });
      });
    }
    return map;
  }, [schema.relations, schema.tables]);

  // Flatten all columns into a searchable row structure
  const allColumns: ColumnRow[] = useMemo(() => {
    const rows: ColumnRow[] = [];
    for (const table of schema.tables) {
      for (const field of table.fields) {
        const fk = fkLookup.get(`${table.id}.${field.name}`);
        rows.push({
          tableId: table.id,
          tableName: table.name,
          tableColor: table.color,
          columnName: field.name,
          columnType: field.type || "varchar",
          isPk: Boolean(field.primaryKey),
          isFk: Boolean(fk),
          fkTarget: fk,
          isNotNull: Boolean(field.notNull || field.primaryKey),
          isUnique: Boolean(field.unique),
          isIncrement: Boolean(field.increment),
          defaultValue: field.defaultValue,
          note: field.note || "",
        });
      }
    }
    return rows;
  }, [schema.tables, fkLookup]);

  // Filter columns
  const filteredColumns = useMemo(() => {
    return allColumns.filter((col) => {
      // Table filter
      if (selectedTableFilter !== "ALL" && col.tableName !== selectedTableFilter) {
        return false;
      }
      // Flag filter
      if (flagFilter === "PK" && !col.isPk) return false;
      if (flagFilter === "FK" && !col.isFk) return false;
      if (flagFilter === "REQ" && !col.isNotNull) return false;
      if (flagFilter === "NOTES" && !col.note) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTable = col.tableName.toLowerCase().includes(q);
        const matchesCol = col.columnName.toLowerCase().includes(q);
        const matchesType = col.columnType.toLowerCase().includes(q);
        const matchesNote = col.note.toLowerCase().includes(q);
        const matchesFk = col.fkTarget ? col.fkTarget.table.toLowerCase().includes(q) : false;
        if (!matchesTable && !matchesCol && !matchesType && !matchesNote && !matchesFk) {
          return false;
        }
      }

      return true;
    });
  }, [allColumns, selectedTableFilter, flagFilter, searchQuery]);

  // Filter tables
  const filteredTables = useMemo(() => {
    return schema.tables.filter((table) => {
      if (selectedTableFilter !== "ALL" && table.name !== selectedTableFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = table.name.toLowerCase().includes(q);
        const matchesNote = table.note.toLowerCase().includes(q);
        const matchesFields = table.fields.some((f) => f.name.toLowerCase().includes(q));
        if (!matchesName && !matchesNote && !matchesFields) return false;
      }
      return true;
    });
  }, [schema.tables, selectedTableFilter, searchQuery]);

  // Overall Statistics
  const stats = useMemo(() => {
    const totalTables = schema.tables.length;
    const totalColumns = allColumns.length;
    const totalPk = allColumns.filter((c) => c.isPk).length;
    const totalFk = allColumns.filter((c) => c.isFk).length;
    return { totalTables, totalColumns, totalPk, totalFk };
  }, [schema.tables, allColumns]);

  // Export to CSV
  const handleExportCSV = () => {
    let csv = "";
    if (activeTab === "columns") {
      csv = "Table,Column,Type,Primary Key,Foreign Key,FK Reference,Required,Unique,Default Value,Note\n";
      for (const row of filteredColumns) {
        const fkRef = row.fkTarget ? `${row.fkTarget.table}.${row.fkTarget.field}` : "";
        const cleanNote = (row.note || "").replace(/"/g, '""');
        csv += `"${row.tableName}","${row.columnName}","${row.columnType}","${row.isPk}","${row.isFk}","${fkRef}","${row.isNotNull}","${row.isUnique}","${row.defaultValue || ""}","${cleanNote}"\n`;
      }
    } else {
      csv = "Table,Schema,Header Color,Fields Count,Note\n";
      for (const table of filteredTables) {
        const cleanNote = (table.note || "").replace(/"/g, '""');
        csv += `"${table.name}","${table.schema || "public"}","${table.color}","${table.fields.length}","${cleanNote}"\n`;
      }
    }

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${schemaName.toLowerCase().replace(/\s+/g, "_")}_${activeTab}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setShowExportMenu(false);
  };

  // Export to JSON
  const handleExportJSON = () => {
    const data = activeTab === "columns" ? filteredColumns : filteredTables;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${schemaName.toLowerCase().replace(/\s+/g, "_")}_${activeTab}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setShowExportMenu(false);
  };

  // Export to Markdown
  const handleExportMarkdown = () => {
    let md = `# Data Dictionary: ${schemaName}\n\n`;
    if (activeTab === "columns") {
      md += `| Table | Column | Type | Flags | Default | Note |\n| :--- | :--- | :--- | :--- | :--- | :--- |\n`;
      for (const row of filteredColumns) {
        const flags = [
          row.isPk ? "PK" : "",
          row.isFk ? `FK(→ ${row.fkTarget?.table}.${row.fkTarget?.field})` : "",
          row.isNotNull ? "NOT NULL" : "",
          row.isUnique ? "UNIQUE" : "",
        ]
          .filter(Boolean)
          .join(", ");
        const note = (row.note || "-").replace(/\|/g, "\\|");
        md += `| \`${row.tableName}\` | **\`${row.columnName}\`** | \`${row.columnType}\` | ${flags || "-"} | ${row.defaultValue ? `\`${row.defaultValue}\`` : "-"} | ${note} |\n`;
      }
    } else {
      md += `| Table Name | Schema | Field Count | Header Color | Description / Remarks |\n| :--- | :--- | :--- | :--- | :--- |\n`;
      for (const t of filteredTables) {
        md += `| **\`${t.name}\`** | ${t.schema || "public"} | ${t.fields.length} | \`${t.color}\` | ${(t.note || "-").replace(/\|/g, "\\|")} |\n`;
      }
    }

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${schemaName.toLowerCase().replace(/\s+/g, "_")}_${activeTab}.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setShowExportMenu(false);
  };

  return (
    <div className="data-dictionary-container" style={{ display: "flex", flexDirection: "column", height: "100%", background: "#0b0f17", color: "#f1f5f9" }}>
      {/* Top Banner / Header */}
      <div
        style={{
          padding: "16px 24px",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          background: "linear-gradient(180deg, rgba(30, 41, 59, 0.4) 0%, rgba(15, 23, 42, 0.2) 100%)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 34,
                height: 34,
                borderRadius: 8,
                background: "linear-gradient(135deg, rgba(99, 102, 241, 0.25), rgba(168, 85, 247, 0.25))",
                border: "1px solid rgba(168, 85, 247, 0.4)",
                color: "#c084fc",
              }}
            >
              <Database size={18} />
            </span>
            <div>
              <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700, letterSpacing: "-0.01em", color: "#f8fafc" }}>
                System Definition & Data Dictionary
              </h2>
              <p style={{ margin: 0, fontSize: "0.82rem", color: "#94a3b8" }}>
                ServiceNow-style schema metadata dictionary for <strong style={{ color: "#e2e8f0" }}>{schemaName}</strong>
              </p>
            </div>
          </div>
        </div>

        {/* Quick Statistics Badges */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 12px",
              background: "rgba(255, 255, 255, 0.04)",
              borderRadius: 8,
              border: "1px solid rgba(255, 255, 255, 0.08)",
              fontSize: "0.82rem",
            }}
          >
            <TableIcon size={14} style={{ color: "#38bdf8" }} />
            <span style={{ color: "#94a3b8" }}>Tables:</span>
            <strong style={{ color: "#f8fafc" }}>{stats.totalTables}</strong>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 12px",
              background: "rgba(255, 255, 255, 0.04)",
              borderRadius: 8,
              border: "1px solid rgba(255, 255, 255, 0.08)",
              fontSize: "0.82rem",
            }}
          >
            <Columns size={14} style={{ color: "#a855f7" }} />
            <span style={{ color: "#94a3b8" }}>Columns:</span>
            <strong style={{ color: "#f8fafc" }}>{stats.totalColumns}</strong>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 12px",
              background: "rgba(234, 179, 8, 0.08)",
              borderRadius: 8,
              border: "1px solid rgba(234, 179, 8, 0.25)",
              fontSize: "0.82rem",
            }}
          >
            <Key size={14} style={{ color: "#fbbf24" }} />
            <span style={{ color: "#fde68a" }}>Primary Keys:</span>
            <strong style={{ color: "#fbbf24" }}>{stats.totalPk}</strong>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 12px",
              background: "rgba(56, 189, 248, 0.08)",
              borderRadius: 8,
              border: "1px solid rgba(56, 189, 248, 0.25)",
              fontSize: "0.82rem",
            }}
          >
            <Link2 size={14} style={{ color: "#38bdf8" }} />
            <span style={{ color: "#bae6fd" }}>Foreign Keys:</span>
            <strong style={{ color: "#38bdf8" }}>{stats.totalFk}</strong>
          </div>

          {/* Export Dropdown */}
          <div style={{ position: "relative" }}>
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 14px",
                background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
                border: "1px solid rgba(255, 255, 255, 0.15)",
                borderRadius: 8,
                color: "#ffffff",
                fontSize: "0.82rem",
                fontWeight: 600,
                cursor: "pointer",
                boxShadow: "0 2px 8px rgba(37, 99, 235, 0.3)",
              }}
            >
              <Download size={14} />
              Export
            </button>

            {showExportMenu && (
              <div
                style={{
                  position: "absolute",
                  right: 0,
                  top: "calc(100% + 6px)",
                  background: "#1e293b",
                  border: "1px solid rgba(255, 255, 255, 0.12)",
                  borderRadius: 8,
                  padding: "6px",
                  zIndex: 50,
                  boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.5)",
                  minWidth: 170,
                }}
              >
                <button
                  onClick={handleExportCSV}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    width: "100%",
                    padding: "8px 12px",
                    background: "transparent",
                    border: "none",
                    borderRadius: 6,
                    color: "#e2e8f0",
                    fontSize: "0.82rem",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <FileSpreadsheet size={15} style={{ color: "#22c55e" }} />
                  Export to CSV
                </button>
                <button
                  onClick={handleExportJSON}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    width: "100%",
                    padding: "8px 12px",
                    background: "transparent",
                    border: "none",
                    borderRadius: 6,
                    color: "#e2e8f0",
                    fontSize: "0.82rem",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <FileJson size={15} style={{ color: "#eab308" }} />
                  Export to JSON
                </button>
                <button
                  onClick={handleExportMarkdown}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    width: "100%",
                    padding: "8px 12px",
                    background: "transparent",
                    border: "none",
                    borderRadius: 6,
                    color: "#e2e8f0",
                    fontSize: "0.82rem",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <FileText size={15} style={{ color: "#38bdf8" }} />
                  Export to Markdown
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Control Bar: Tabs, Search & Filters */}
      <div
        style={{
          padding: "12px 24px",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          background: "rgba(15, 23, 42, 0.6)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        {/* Tab Toggle: Columns (sys_dictionary) vs Tables (sys_db_object) */}
        <div style={{ display: "flex", background: "rgba(0, 0, 0, 0.3)", padding: 3, borderRadius: 8, border: "1px solid rgba(255, 255, 255, 0.08)" }}>
          <button
            onClick={() => setActiveTab("columns")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 14px",
              background: activeTab === "columns" ? "rgba(99, 102, 241, 0.25)" : "transparent",
              color: activeTab === "columns" ? "#ffffff" : "#94a3b8",
              border: activeTab === "columns" ? "1px solid rgba(99, 102, 241, 0.4)" : "none",
              borderRadius: 6,
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <Columns size={14} />
            Columns (sys_dictionary)
            <span style={{ fontSize: "0.75rem", opacity: 0.7 }}>({filteredColumns.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("tables")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 14px",
              background: activeTab === "tables" ? "rgba(99, 102, 241, 0.25)" : "transparent",
              color: activeTab === "tables" ? "#ffffff" : "#94a3b8",
              border: activeTab === "tables" ? "1px solid rgba(99, 102, 241, 0.4)" : "none",
              borderRadius: 6,
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <TableIcon size={14} />
            Tables (sys_db_object)
            <span style={{ fontSize: "0.75rem", opacity: 0.7 }}>({filteredTables.length})</span>
          </button>
        </div>

        {/* Search & Filters */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {/* Search Box */}
          <div style={{ position: "relative", minWidth: 260 }}>
            <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#64748b" }} />
            <input
              type="text"
              placeholder={activeTab === "columns" ? "Search columns, tables, types, notes..." : "Search tables..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                padding: "7px 12px 7px 32px",
                background: "rgba(0, 0, 0, 0.35)",
                border: "1px solid rgba(255, 255, 255, 0.12)",
                borderRadius: 8,
                color: "#f8fafc",
                fontSize: "0.82rem",
                outline: "none",
              }}
            />
          </div>

          {/* Table Selector Filter */}
          <select
            value={selectedTableFilter}
            onChange={(e) => setSelectedTableFilter(e.target.value)}
            style={{
              padding: "7px 12px",
              background: "rgba(0, 0, 0, 0.35)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              borderRadius: 8,
              color: "#e2e8f0",
              fontSize: "0.82rem",
              outline: "none",
              cursor: "pointer",
            }}
          >
            <option value="ALL">All Tables ({schema.tables.length})</option>
            {schema.tables.map((t) => (
              <option key={t.id} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>

          {/* Flag filter (columns tab only) */}
          {activeTab === "columns" && (
            <div style={{ display: "flex", gap: 4, background: "rgba(0, 0, 0, 0.3)", padding: 2, borderRadius: 8, border: "1px solid rgba(255, 255, 255, 0.08)" }}>
              {(
                [
                  { key: "ALL", label: "All" },
                  { key: "PK", label: "PK" },
                  { key: "FK", label: "FK" },
                  { key: "REQ", label: "Mandatory" },
                  { key: "NOTES", label: "With Notes" },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  onClick={() => setFlagFilter(f.key)}
                  style={{
                    padding: "4px 8px",
                    background: flagFilter === f.key ? "rgba(255, 255, 255, 0.12)" : "transparent",
                    color: flagFilter === f.key ? "#ffffff" : "#94a3b8",
                    border: "none",
                    borderRadius: 6,
                    fontSize: "0.75rem",
                    fontWeight: flagFilter === f.key ? 600 : 400,
                    cursor: "pointer",
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Dictionary Table Content */}
      <div style={{ flex: 1, overflow: "auto", padding: "16px 24px" }}>
        {activeTab === "columns" ? (
          <div
            style={{
              background: "#111827",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              borderRadius: 10,
              overflow: "hidden",
              boxShadow: "0 4px 20px rgba(0, 0, 0, 0.3)",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.82rem" }}>
              <thead>
                <tr style={{ background: "rgba(255, 255, 255, 0.04)", borderBottom: "1px solid rgba(255, 255, 255, 0.1)", color: "#94a3b8" }}>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Table</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Column Name</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Type</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Key / Relations</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Flags</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Default</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Description / Notes</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600, textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredColumns.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: 48, textAlign: "center", color: "#64748b" }}>
                      No matching columns found in current schema.
                    </td>
                  </tr>
                ) : (
                  filteredColumns.map((col, idx) => {
                    const rowKey = `${col.tableId}::${col.columnName}`;
                    return (
                      <tr
                        key={rowKey}
                        style={{
                          borderBottom: "1px solid rgba(255, 255, 255, 0.04)",
                          background: idx % 2 === 0 ? "rgba(255, 255, 255, 0.01)" : "transparent",
                          transition: "background 0.15s ease",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(99, 102, 241, 0.06)")}
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = idx % 2 === 0 ? "rgba(255, 255, 255, 0.01)" : "transparent")
                        }
                      >
                        {/* Table Name */}
                        <td style={{ padding: "10px 16px", whiteSpace: "nowrap" }}>
                          <span
                            onClick={() => setSelectedTableFilter(col.tableName)}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              cursor: "pointer",
                              color: "#cbd5e1",
                              fontWeight: 500,
                            }}
                            title="Filter by this table"
                          >
                            <span
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: "50%",
                                background: col.tableColor || "#94a3b8",
                                display: "inline-block",
                              }}
                            />
                            {col.tableName}
                          </span>
                        </td>

                        {/* Column Name */}
                        <td style={{ padding: "10px 16px", fontFamily: "var(--font-mono, monospace)", color: "#f8fafc", fontWeight: 600 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span>{col.columnName}</span>
                            <button
                              onClick={(e) => handleCopy(`${col.tableName}.${col.columnName}`, rowKey, e)}
                              style={{
                                background: "none",
                                border: "none",
                                color: copiedId === rowKey ? "#22c55e" : "#64748b",
                                cursor: "pointer",
                                padding: 2,
                                display: "inline-flex",
                                alignItems: "center",
                              }}
                              title="Copy table.column"
                            >
                              {copiedId === rowKey ? <Check size={12} /> : <Copy size={12} />}
                            </button>
                          </div>
                        </td>

                        {/* Type */}
                        <td style={{ padding: "10px 16px" }}>
                          <span
                            style={{
                              fontFamily: "var(--font-mono, monospace)",
                              fontSize: "0.78rem",
                              color: "#38bdf8",
                              background: "rgba(56, 189, 248, 0.1)",
                              padding: "2px 6px",
                              borderRadius: 4,
                              border: "1px solid rgba(56, 189, 248, 0.2)",
                            }}
                          >
                            {col.columnType}
                          </span>
                        </td>

                        {/* Key / Relations */}
                        <td style={{ padding: "10px 16px", whiteSpace: "nowrap" }}>
                          {col.isPk && (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "2px 7px",
                                background: "rgba(234, 179, 8, 0.15)",
                                border: "1px solid rgba(234, 179, 8, 0.4)",
                                color: "#fbbf24",
                                borderRadius: 4,
                                fontWeight: 700,
                                fontSize: "0.72rem",
                                marginRight: 6,
                              }}
                            >
                              <Key size={11} /> PK
                            </span>
                          )}

                          {col.isFk && col.fkTarget && (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "2px 7px",
                                background: "rgba(56, 189, 248, 0.12)",
                                border: "1px solid rgba(56, 189, 248, 0.35)",
                                color: "#38bdf8",
                                borderRadius: 4,
                                fontSize: "0.72rem",
                                cursor: "pointer",
                              }}
                              onClick={() => onNavigateToTable?.(col.fkTarget!.table, col.fkTarget!.field)}
                              title={`References ${col.fkTarget.table}.${col.fkTarget.field}`}
                            >
                              <Link2 size={11} /> → {col.fkTarget.table}.{col.fkTarget.field}
                            </span>
                          )}
                        </td>

                        {/* Flags */}
                        <td style={{ padding: "10px 16px", whiteSpace: "nowrap" }}>
                          <div style={{ display: "flex", gap: 4 }}>
                            {col.isNotNull && (
                              <span
                                style={{
                                  padding: "2px 6px",
                                  background: "rgba(239, 68, 68, 0.1)",
                                  border: "1px solid rgba(239, 68, 68, 0.3)",
                                  color: "#f87171",
                                  borderRadius: 4,
                                  fontSize: "0.7rem",
                                  fontWeight: 600,
                                }}
                                title="Mandatory field (NOT NULL)"
                              >
                                * Req
                              </span>
                            )}
                            {col.isUnique && (
                              <span
                                style={{
                                  padding: "2px 6px",
                                  background: "rgba(168, 85, 247, 0.1)",
                                  border: "1px solid rgba(168, 85, 247, 0.3)",
                                  color: "#c084fc",
                                  borderRadius: 4,
                                  fontSize: "0.7rem",
                                }}
                                title="Unique constraint"
                              >
                                Unique
                              </span>
                            )}
                            {col.isIncrement && (
                              <span
                                style={{
                                  padding: "2px 6px",
                                  background: "rgba(34, 197, 94, 0.1)",
                                  border: "1px solid rgba(34, 197, 94, 0.3)",
                                  color: "#4ade80",
                                  borderRadius: 4,
                                  fontSize: "0.7rem",
                                }}
                                title="Auto-increment"
                              >
                                AutoInc
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Default Value */}
                        <td style={{ padding: "10px 16px", fontFamily: "var(--font-mono, monospace)", color: "#94a3b8", fontSize: "0.78rem" }}>
                          {col.defaultValue ? col.defaultValue : <span style={{ opacity: 0.3 }}>-</span>}
                        </td>

                        {/* Description / Note */}
                        <td style={{ padding: "10px 16px", color: col.note ? "#e2e8f0" : "#64748b", maxWidth: 260 }}>
                          {col.note ? (
                            <span style={{ display: "inline-block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 250 }} title={col.note}>
                              {col.note}
                            </span>
                          ) : (
                            <span style={{ opacity: 0.3 }}>-</span>
                          )}
                        </td>

                        {/* Actions */}
                        <td style={{ padding: "10px 16px", textAlign: "right", whiteSpace: "nowrap" }}>
                          <button
                            onClick={() => onNavigateToTable?.(col.tableId, col.columnName)}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "4px 8px",
                              background: "rgba(255, 255, 255, 0.05)",
                              border: "1px solid rgba(255, 255, 255, 0.1)",
                              borderRadius: 6,
                              color: "#cbd5e1",
                              fontSize: "0.75rem",
                              cursor: "pointer",
                            }}
                            title="Jump to table and column in ERD diagram"
                          >
                            <ExternalLink size={12} />
                            View ERD
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Tables Tab (sys_db_object) */
          <div
            style={{
              background: "#111827",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              borderRadius: 10,
              overflow: "hidden",
              boxShadow: "0 4px 20px rgba(0, 0, 0, 0.3)",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.82rem" }}>
              <thead>
                <tr style={{ background: "rgba(255, 255, 255, 0.04)", borderBottom: "1px solid rgba(255, 255, 255, 0.1)", color: "#94a3b8" }}>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Table Name</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Schema / Scope</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Color Theme</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Fields Count</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Relations</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600 }}>Description / Note</th>
                  <th style={{ padding: "12px 16px", fontWeight: 600, textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTables.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: 48, textAlign: "center", color: "#64748b" }}>
                      No matching tables found.
                    </td>
                  </tr>
                ) : (
                  filteredTables.map((table, idx) => {
                    const relCount = schema.relations.filter(
                      (r) => r.source.tableId === table.id || r.target.tableId === table.id
                    ).length;

                    return (
                      <tr
                        key={table.id}
                        style={{
                          borderBottom: "1px solid rgba(255, 255, 255, 0.04)",
                          background: idx % 2 === 0 ? "rgba(255, 255, 255, 0.01)" : "transparent",
                          transition: "background 0.15s ease",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(99, 102, 241, 0.06)")}
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = idx % 2 === 0 ? "rgba(255, 255, 255, 0.01)" : "transparent")
                        }
                      >
                        {/* Table Name */}
                        <td style={{ padding: "12px 16px", fontWeight: 600, color: "#f8fafc" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span
                              style={{
                                width: 12,
                                height: 12,
                                borderRadius: 3,
                                background: table.color || "#94a3b8",
                                display: "inline-block",
                              }}
                            />
                            <span>{table.name}</span>
                            <button
                              onClick={(e) => handleCopy(table.name, `t-${table.id}`, e)}
                              style={{
                                background: "none",
                                border: "none",
                                color: copiedId === `t-${table.id}` ? "#22c55e" : "#64748b",
                                cursor: "pointer",
                                padding: 2,
                                display: "inline-flex",
                                alignItems: "center",
                              }}
                              title="Copy table name"
                            >
                              {copiedId === `t-${table.id}` ? <Check size={12} /> : <Copy size={12} />}
                            </button>
                          </div>
                        </td>

                        {/* Schema / Scope */}
                        <td style={{ padding: "12px 16px", color: "#94a3b8" }}>{table.schema || "public"}</td>

                        {/* Color Theme */}
                        <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono, monospace)", color: "#cbd5e1" }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <span style={{ width: 10, height: 10, borderRadius: "50%", background: table.color }} />
                            {table.color}
                          </span>
                        </td>

                        {/* Fields Count */}
                        <td style={{ padding: "12px 16px" }}>
                          <button
                            onClick={() => {
                              setSelectedTableFilter(table.name);
                              setActiveTab("columns");
                            }}
                            style={{
                              background: "rgba(255, 255, 255, 0.05)",
                              border: "1px solid rgba(255, 255, 255, 0.1)",
                              borderRadius: 6,
                              padding: "3px 8px",
                              color: "#38bdf8",
                              fontWeight: 600,
                              cursor: "pointer",
                              fontSize: "0.78rem",
                            }}
                            title="Filter columns to this table"
                          >
                            {table.fields.length} columns →
                          </button>
                        </td>

                        {/* Relations */}
                        <td style={{ padding: "12px 16px", color: "#94a3b8" }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <Link2 size={13} style={{ color: "#a855f7" }} />
                            {relCount} link{relCount === 1 ? "" : "s"}
                          </span>
                        </td>

                        {/* Description / Note */}
                        <td style={{ padding: "12px 16px", color: table.note ? "#e2e8f0" : "#64748b", maxWidth: 280 }}>
                          {table.note ? (
                            <span style={{ display: "inline-block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 270 }} title={table.note}>
                              {table.note}
                            </span>
                          ) : (
                            <span style={{ opacity: 0.3 }}>-</span>
                          )}
                        </td>

                        {/* Actions */}
                        <td style={{ padding: "12px 16px", textAlign: "right", whiteSpace: "nowrap" }}>
                          <button
                            onClick={() => onNavigateToTable?.(table.id)}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "4px 10px",
                              background: "rgba(99, 102, 241, 0.15)",
                              border: "1px solid rgba(99, 102, 241, 0.35)",
                              borderRadius: 6,
                              color: "#818cf8",
                              fontSize: "0.78rem",
                              fontWeight: 500,
                              cursor: "pointer",
                            }}
                            title="Jump to table in ERD diagram"
                          >
                            <ExternalLink size={12} />
                            View in ERD
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
