"use client";

import { useState } from "react";
import { Check, KeyRound, Sparkles, X, Asterisk, Fingerprint, ArrowUp10 } from "lucide-react";
import type { SchemaField } from "@/lib/schema";
import type { FieldInput } from "@/lib/dbml-fields";

const COMMON_DATA_TYPES = [
  "varchar(255)",
  "varchar(100)",
  "text",
  "integer",
  "bigint",
  "smallint",
  "boolean",
  "timestamp",
  "timestamptz",
  "date",
  "uuid",
  "decimal(10,2)",
  "float",
  "json",
  "jsonb",
];

interface FieldEditorFormProps {
  tableName: string;
  initialField?: SchemaField | null;
  existingFieldNames: string[];
  onSave: (field: FieldInput) => void;
  onCancel: () => void;
}

export function FieldEditorForm({
  tableName,
  initialField,
  existingFieldNames,
  onSave,
  onCancel,
}: FieldEditorFormProps) {
  const isEditing = Boolean(initialField);

  const [name, setName] = useState(initialField?.name || "");
  const [type, setType] = useState(initialField?.type || "varchar(255)");
  const [primaryKey, setPrimaryKey] = useState(initialField?.primaryKey || false);
  const [notNull, setNotNull] = useState(initialField?.notNull || false);
  const [unique, setUnique] = useState(initialField?.unique || false);
  const [increment, setIncrement] = useState(initialField?.increment || false);
  const [defaultValue, setDefaultValue] = useState(initialField?.defaultValue || "");
  const [note, setNote] = useState(initialField?.note || "");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Field name is required.");
      return;
    }

    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleanName)) {
      setError("Field name must start with a letter/underscore and contain only letters, numbers, and underscores.");
      return;
    }

    // Check collision
    const otherNames = existingFieldNames
      .filter((n) => !isEditing || n.toLowerCase() !== initialField?.name.toLowerCase())
      .map((n) => n.toLowerCase());

    if (otherNames.includes(cleanName.toLowerCase())) {
      setError(`A field named "${cleanName}" already exists in table "${tableName}".`);
      return;
    }

    const cleanType = type.trim();
    if (!cleanType) {
      setError("Data type is required.");
      return;
    }

    setError(null);
    onSave({
      name: cleanName,
      type: cleanType,
      primaryKey,
      notNull: primaryKey ? true : notNull,
      unique,
      increment,
      defaultValue: defaultValue.trim() || undefined,
      note: note.trim() || undefined,
    });
  };

  return (
    <form className="field-editor-form" onSubmit={handleSubmit}>
      <div className="field-editor-header">
        <h4>{isEditing ? `Edit Field "${initialField?.name}"` : `Add Field to ${tableName}`}</h4>
        <button
          type="button"
          className="icon-button"
          onClick={onCancel}
          title="Cancel"
          aria-label="Cancel"
        >
          <X size={14} />
        </button>
      </div>

      {error && <div className="field-editor-error">{error}</div>}

      <div className="form-group">
        <label htmlFor="field-name-input">Field Name</label>
        <input
          id="field-name-input"
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          placeholder="e.g. status, customer_id"
          autoFocus
          className="form-control"
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="field-type-input">Data Type</label>
        <div className="type-input-container">
          <input
            id="field-type-input"
            list="common-types-list"
            type="text"
            value={type}
            onChange={(e) => setType(e.target.value)}
            placeholder="e.g. varchar(255), integer"
            className="form-control"
            required
          />
          <datalist id="common-types-list">
            {COMMON_DATA_TYPES.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
        <div className="type-preset-pills">
          {["varchar(255)", "integer", "boolean", "uuid", "timestamp", "text"].map((t) => (
            <button
              key={t}
              type="button"
              className={`preset-pill ${type === t ? "is-active" : ""}`}
              onClick={() => setType(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="form-group">
        <label>Attributes & Constraints</label>
        <div className="attribute-toggles">
          <label className={`toggle-chip ${primaryKey ? "is-active" : ""}`}>
            <input
              type="checkbox"
              checked={primaryKey}
              onChange={(e) => {
                setPrimaryKey(e.target.checked);
                if (e.target.checked) setNotNull(true);
              }}
            />
            <KeyRound size={12} />
            <span>Primary Key</span>
          </label>

          <label className={`toggle-chip ${notNull || primaryKey ? "is-active" : ""}`}>
            <input
              type="checkbox"
              checked={notNull || primaryKey}
              disabled={primaryKey}
              onChange={(e) => setNotNull(e.target.checked)}
            />
            <Asterisk size={12} />
            <span>Required (Not Null)</span>
          </label>

          <label className={`toggle-chip ${unique ? "is-active" : ""}`}>
            <input
              type="checkbox"
              checked={unique}
              onChange={(e) => setUnique(e.target.checked)}
            />
            <Fingerprint size={12} />
            <span>Unique</span>
          </label>

          <label className={`toggle-chip ${increment ? "is-active" : ""}`}>
            <input
              type="checkbox"
              checked={increment}
              onChange={(e) => setIncrement(e.target.checked)}
            />
            <ArrowUp10 size={12} />
            <span>Auto Increment</span>
          </label>
        </div>
      </div>

      <div className="form-group">
        <label htmlFor="field-default-input">Default Value (Optional)</label>
        <input
          id="field-default-input"
          type="text"
          value={defaultValue}
          onChange={(e) => setDefaultValue(e.target.value)}
          placeholder="e.g. 'active', 0, `now()`"
          className="form-control"
        />
      </div>

      <div className="form-group">
        <label htmlFor="field-note-input">Note / Description (Optional)</label>
        <textarea
          id="field-note-input"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What does this field store?"
          className="form-control form-textarea"
          rows={2}
        />
      </div>

      <div className="field-editor-actions">
        <button type="button" className="button secondary small" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="button primary small">
          <Check size={13} />
          <span>{isEditing ? "Save Changes" : "Add Field"}</span>
        </button>
      </div>
    </form>
  );
}
