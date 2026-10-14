"use client";

import { useState, useEffect } from "react";
import { Plus, X, Table2, KeyRound, Sparkles, Check, Trash2 } from "lucide-react";
import type { TableInput, FieldInput } from "@/lib/dbml-fields";

const PRESET_HEADER_COLORS = [
  "#b9ddd1",
  "#bdd1ee",
  "#dccbed",
  "#ecd6b3",
  "#eac8c2",
  "#c9d8b5",
  "#f2cfc7",
  "#cfdce8",
];

const COMMON_PK_TYPES = [
  "integer",
  "bigint",
  "uuid",
  "varchar(64)",
  "serial",
];

const COMMON_COLUMN_TYPES = [
  "varchar(255)",
  "text",
  "integer",
  "boolean",
  "timestamp",
  "decimal(10,2)",
  "uuid",
  "jsonb",
];

interface QuickColumn {
  name: string;
  type: string;
  notNull: boolean;
}

interface TableEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tableInput: TableInput) => void;
  existingTableNames: string[];
}

export function TableEditorModal({
  isOpen,
  onClose,
  onSave,
  existingTableNames,
}: TableEditorModalProps) {
  const [tableName, setTableName] = useState("");
  const [schemaName, setSchemaName] = useState("");
  const [selectedColor, setSelectedColor] = useState(PRESET_HEADER_COLORS[0]);
  const [pkName, setPkName] = useState("id");
  const [pkType, setPkType] = useState("integer");
  const [pkIncrement, setPkIncrement] = useState(true);
  const [tableNote, setTableNote] = useState("");
  const [columns, setColumns] = useState<QuickColumn[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTableName("");
      setSchemaName("");
      setSelectedColor(PRESET_HEADER_COLORS[Math.floor(Math.random() * PRESET_HEADER_COLORS.length)]);
      setPkName("id");
      setPkType("integer");
      setPkIncrement(true);
      setTableNote("");
      setColumns([]);
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddColumn = () => {
    setColumns((prev) => [...prev, { name: "", type: "varchar(255)", notNull: false }]);
  };

  const handleRemoveColumn = (index: number) => {
    setColumns((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateColumn = (index: number, updates: Partial<QuickColumn>) => {
    setColumns((prev) =>
      prev.map((col, i) => (i === index ? { ...col, ...updates } : col))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = tableName.trim();
    if (!cleanName) {
      setError("Table name is required.");
      return;
    }

    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleanName)) {
      setError("Table name must start with a letter/underscore and contain only alphanumeric characters.");
      return;
    }

    if (existingTableNames.some((n) => n.toLowerCase() === cleanName.toLowerCase())) {
      setError(`A table named "${cleanName}" already exists.`);
      return;
    }

    const cleanPkName = pkName.trim() || "id";
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleanPkName)) {
      setError("Primary key name must contain only valid identifier characters.");
      return;
    }

    // Build fields list
    const fields: FieldInput[] = [
      {
        name: cleanPkName,
        type: pkType,
        primaryKey: true,
        increment: pkIncrement && (pkType === "integer" || pkType === "bigint"),
      },
    ];

    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      const colName = col.name.trim();
      if (!colName) continue;
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(colName)) {
        setError(`Column #${i + 1} "${colName}" has an invalid identifier name.`);
        return;
      }
      if (fields.some((f) => f.name.toLowerCase() === colName.toLowerCase())) {
        setError(`Duplicate column name "${colName}".`);
        return;
      }
      fields.push({
        name: colName,
        type: col.type.trim() || "varchar(255)",
        notNull: col.notNull,
      });
    }

    setError(null);
    onSave({
      name: cleanName,
      schema: schemaName.trim() || undefined,
      color: selectedColor,
      note: tableNote.trim() || undefined,
      fields,
    });
  };

  return (
    <div
      className="table-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-table-title"
    >
      <div className="table-modal-content">
        <div className="table-modal-header">
          <div className="table-modal-title-group">
            <div className="table-modal-icon">
              <Table2 size={20} />
            </div>
            <div>
              <h2 id="add-table-title">Add New Table</h2>
              <p className="table-modal-subtitle">
                Define table name, primary key, and columns visually.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close add table modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="table-modal-body">
          {error && <div className="field-editor-error">{error}</div>}

          <div className="table-form-row">
            <div className="form-group flex-2">
              <label htmlFor="new-table-name">Table Name *</label>
              <input
                id="new-table-name"
                type="text"
                className="form-control"
                placeholder="e.g. invoices, transactions"
                value={tableName}
                onChange={(e) => {
                  setTableName(e.target.value);
                  if (error) setError(null);
                }}
                autoFocus
              />
            </div>

            <div className="form-group flex-1">
              <label htmlFor="new-table-schema">Schema (Optional)</label>
              <input
                id="new-table-schema"
                type="text"
                className="form-control"
                placeholder="e.g. public"
                value={schemaName}
                onChange={(e) => setSchemaName(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label>Header Color</label>
            <div className="table-color-selector">
              <div className="table-swatches-row">
                {PRESET_HEADER_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`table-color-swatch ${selectedColor === color ? "active" : ""}`}
                    style={{ background: color }}
                    onClick={() => setSelectedColor(color)}
                    aria-label={`Select color ${color}`}
                  >
                    {selectedColor === color && <Check size={12} />}
                  </button>
                ))}
              </div>
              <div className="table-custom-color-wrap">
                <input
                  type="color"
                  value={selectedColor}
                  onChange={(e) => setSelectedColor(e.target.value)}
                  className="table-native-color-picker"
                  title="Pick custom color"
                />
                <code>{selectedColor.toUpperCase()}</code>
              </div>
            </div>
          </div>

          <div className="table-pk-section">
            <div className="pk-section-header">
              <KeyRound size={13} className="pk-icon" />
              <span>PRIMARY KEY</span>
            </div>
            <div className="table-form-row">
              <div className="form-group flex-2">
                <label htmlFor="pk-name-input">PK Column Name</label>
                <input
                  id="pk-name-input"
                  type="text"
                  className="form-control"
                  value={pkName}
                  onChange={(e) => setPkName(e.target.value)}
                  placeholder="id"
                />
              </div>

              <div className="form-group flex-2">
                <label htmlFor="pk-type-select">PK Data Type</label>
                <select
                  id="pk-type-select"
                  className="form-control"
                  value={pkType}
                  onChange={(e) => {
                    const newType = e.target.value;
                    setPkType(newType);
                    setPkIncrement(newType === "integer" || newType === "bigint");
                  }}
                >
                  {COMMON_PK_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {(pkType === "integer" || pkType === "bigint") && (
                <div className="form-group pk-increment-group">
                  <label htmlFor="pk-increment-check">Auto Increment</label>
                  <label className="checkbox-container">
                    <input
                      id="pk-increment-check"
                      type="checkbox"
                      checked={pkIncrement}
                      onChange={(e) => setPkIncrement(e.target.checked)}
                    />
                    <span>Increment</span>
                  </label>
                </div>
              )}
            </div>
          </div>

          <div className="table-columns-section">
            <div className="columns-section-header">
              <span>ADDITIONAL COLUMNS (OPTIONAL)</span>
              <button
                type="button"
                className="button ghost small add-col-btn"
                onClick={handleAddColumn}
              >
                <Plus size={12} />
                <span>Add Column</span>
              </button>
            </div>

            {columns.length === 0 ? (
              <p className="no-columns-hint">
                You can add extra columns now or add them later directly from the canvas.
              </p>
            ) : (
              <div className="quick-columns-list">
                {columns.map((col, index) => (
                  <div key={index} className="quick-column-row">
                    <input
                      type="text"
                      className="form-control"
                      placeholder="column_name"
                      value={col.name}
                      onChange={(e) => handleUpdateColumn(index, { name: e.target.value })}
                    />
                    <select
                      className="form-control"
                      value={col.type}
                      onChange={(e) => handleUpdateColumn(index, { type: e.target.value })}
                    >
                      {COMMON_COLUMN_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <label className="checkbox-container small-check" title="Required (NOT NULL)">
                      <input
                        type="checkbox"
                        checked={col.notNull}
                        onChange={(e) => handleUpdateColumn(index, { notNull: e.target.checked })}
                      />
                      <span>Not null</span>
                    </label>
                    <button
                      type="button"
                      className="icon-button delete-col-btn"
                      onClick={() => handleRemoveColumn(index)}
                      title="Remove column"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="table-note-input">Table Note / Description (Optional)</label>
            <textarea
              id="table-note-input"
              className="form-control form-textarea"
              placeholder="What entity or data does this table represent?"
              rows={2}
              value={tableNote}
              onChange={(e) => setTableNote(e.target.value)}
            />
          </div>

          <div className="table-modal-footer">
            <button type="button" className="button secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="button primary">
              <Plus size={15} />
              <span>Create Table</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
