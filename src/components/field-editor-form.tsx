"use client";

import { useState, useEffect, useMemo } from "react";
import { Check, KeyRound, Sparkles, X, Asterisk, Fingerprint, ArrowUp10, Link2, RotateCcw } from "lucide-react";
import type { SchemaField, SchemaTable } from "@/lib/schema";
import type { FieldInput, FieldRelationshipInput } from "@/lib/dbml-fields";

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

interface FieldDraft {
  name?: string;
  type?: string;
  primaryKey?: boolean;
  notNull?: boolean;
  unique?: boolean;
  increment?: boolean;
  defaultValue?: string;
  note?: string;
  hasRelationship?: boolean;
  relType?: ">" | "<" | "-" | "<>";
  targetTableName?: string;
  targetFieldName?: string;
  targetNotNull?: boolean;
}

interface FieldEditorFormProps {
  tableName: string;
  tableId?: string;
  initialField?: SchemaField | null;
  initialRelationship?: FieldRelationshipInput | null;
  existingFieldNames: string[];
  tables?: SchemaTable[];
  onSave: (field: FieldInput) => void;
  onCancel: () => void;
}

export function FieldEditorForm({
  tableName,
  tableId,
  initialField,
  initialRelationship,
  existingFieldNames,
  tables = [],
  onSave,
  onCancel,
}: FieldEditorFormProps) {
  const isEditing = Boolean(initialField);
  const draftKey = `schema:draft:field:${tableName}`;

  const initialDraft = useMemo<FieldDraft | null>(() => {
    if (isEditing || typeof window === "undefined") return null;
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as FieldDraft;
      if (
        parsed &&
        typeof parsed === "object" &&
        (parsed.name || parsed.note || parsed.defaultValue || parsed.hasRelationship)
      ) {
        return parsed;
      }
    } catch {}
    return null;
  }, [draftKey, isEditing]);

  const [hasRestoredDraft, setHasRestoredDraft] = useState(() => Boolean(initialDraft));

  const [name, setName] = useState(() => initialDraft?.name ?? initialField?.name ?? "");
  const [type, setType] = useState(() => initialDraft?.type ?? initialField?.type ?? "varchar(255)");
  const [primaryKey, setPrimaryKey] = useState(() => initialDraft?.primaryKey ?? initialField?.primaryKey ?? false);
  const [notNull, setNotNull] = useState(() => initialDraft?.notNull ?? initialField?.notNull ?? false);
  const [unique, setUnique] = useState(() => initialDraft?.unique ?? initialField?.unique ?? false);
  const [increment, setIncrement] = useState(() => initialDraft?.increment ?? initialField?.increment ?? false);
  const [defaultValue, setDefaultValue] = useState(() => initialDraft?.defaultValue ?? initialField?.defaultValue ?? "");
  const [note, setNote] = useState(() => initialDraft?.note ?? initialField?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  // Foreign key reference state
  const [hasRelationship, setHasRelationship] = useState(
    () => initialDraft?.hasRelationship ?? Boolean(initialRelationship)
  );
  const [relType, setRelType] = useState<">" | "<" | "-" | "<>">(
    () => initialDraft?.relType ?? initialRelationship?.type ?? "-"
  );
  const [targetTableName, setTargetTableName] = useState<string>(
    () => initialDraft?.targetTableName ?? initialRelationship?.targetTable ?? ""
  );
  const [targetFieldName, setTargetFieldName] = useState<string>(
    () => initialDraft?.targetFieldName ?? initialRelationship?.targetField ?? ""
  );
  const [targetNotNull, setTargetNotNull] = useState<boolean>(() => {
    if (initialDraft?.targetNotNull !== undefined) {
      return initialDraft.targetNotNull;
    }
    if (initialRelationship?.targetOptional !== undefined) {
      return !initialRelationship.targetOptional;
    }
    return true; // Default target is mandatory
  });

  // Automatically sync uncommitted draft to sessionStorage on changes
  useEffect(() => {
    if (isEditing || typeof window === "undefined") return;
    if (!name && !note && !defaultValue && !hasRelationship && type === "varchar(255)") {
      try {
        sessionStorage.removeItem(draftKey);
      } catch {}
      return;
    }
    try {
      const draft: FieldDraft = {
        name,
        type,
        primaryKey,
        notNull,
        unique,
        increment,
        defaultValue,
        note,
        hasRelationship,
        relType,
        targetTableName,
        targetFieldName,
        targetNotNull,
      };
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {}
  }, [
    isEditing,
    draftKey,
    name,
    type,
    primaryKey,
    notNull,
    unique,
    increment,
    defaultValue,
    note,
    hasRelationship,
    relType,
    targetTableName,
    targetFieldName,
    targetNotNull,
  ]);

  const handleDiscardDraft = () => {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {}
    setName("");
    setType("varchar(255)");
    setPrimaryKey(false);
    setNotNull(false);
    setUnique(false);
    setIncrement(false);
    setDefaultValue("");
    setNote("");
    setHasRelationship(false);
    setRelType("-");
    setTargetTableName("");
    setTargetFieldName("");
    setTargetNotNull(true);
    setHasRestoredDraft(false);
    setError(null);
  };

  const selectedTargetTable = tables.find(
    (t) => t.name.toLowerCase() === targetTableName.toLowerCase()
  );
  const targetTableFields = selectedTargetTable?.fields || [];
  const selectedTargetField = targetTableFields.find(
    (f) => f.name.toLowerCase() === targetFieldName.toLowerCase()
  );

  const handleToggleRelationship = (enabled: boolean) => {
    setHasRelationship(enabled);
    if (enabled && !targetTableName) {
      // Pick first table other than current table (or current table for self-reference)
      const candidateTable =
        tables.find((t) => t.name.toLowerCase() !== tableName.toLowerCase()) || tables[0];
      if (candidateTable) {
        setTargetTableName(candidateTable.name);
        const pk = candidateTable.fields.find((f) => f.primaryKey);
        const chosenField = pk ? pk.name : candidateTable.fields[0]?.name || "";
        setTargetFieldName(chosenField);
        // Automatically sync type if field type is default varchar(255) and target has a known type
        const targetFld = candidateTable.fields.find((f) => f.name === chosenField);
        if (targetFld && type === "varchar(255)" && !initialField) {
          setType(targetFld.type);
        }
        if (targetFld) {
          setTargetNotNull(targetFld.primaryKey || targetFld.notNull !== false);
        }
      }
    }
  };

  const handleTargetTableChange = (newTableName: string) => {
    setTargetTableName(newTableName);
    const targetTbl = tables.find((t) => t.name.toLowerCase() === newTableName.toLowerCase());
    if (targetTbl) {
      const pk = targetTbl.fields.find((f) => f.primaryKey);
      const chosenField = pk ? pk.name : targetTbl.fields[0]?.name || "";
      setTargetFieldName(chosenField);
      const targetFld = targetTbl.fields.find((f) => f.name === chosenField);
      if (targetFld && !initialField) {
        setType(targetFld.type);
      }
      if (targetFld) {
        setTargetNotNull(targetFld.primaryKey || targetFld.notNull !== false);
      }
    } else {
      setTargetFieldName("");
    }
  };

  const handleTargetFieldChange = (newFieldName: string) => {
    setTargetFieldName(newFieldName);
    const targetFld = targetTableFields.find((f) => f.name.toLowerCase() === newFieldName.toLowerCase());
    if (targetFld) {
      setTargetNotNull(targetFld.primaryKey || targetFld.notNull !== false);
    }
  };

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

    if (hasRelationship) {
      if (!targetTableName) {
        setError("Please choose a target table for the foreign key reference.");
        return;
      }
      if (!targetFieldName) {
        setError("Please choose a target column for the foreign key reference.");
        return;
      }
    }

    setError(null);
    try {
      sessionStorage.removeItem(draftKey);
    } catch {}
    setHasRestoredDraft(false);
    onSave({
      name: cleanName,
      type: cleanType,
      primaryKey,
      notNull: primaryKey ? true : notNull,
      unique,
      increment,
      defaultValue: defaultValue.trim() || undefined,
      note: note.trim() || undefined,
      relationship:
        hasRelationship && targetTableName && targetFieldName
          ? {
              type: relType,
              targetTable: targetTableName,
              targetField: targetFieldName,
              targetOptional: !targetNotNull,
            }
          : isEditing && initialRelationship
          ? null
          : undefined,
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

      {hasRestoredDraft && (
        <div className="field-draft-banner">
          <div className="field-draft-info">
            <Sparkles size={13} className="field-draft-icon" />
            <span>Restored uncommitted draft</span>
          </div>
          <button
            type="button"
            className="field-draft-discard-btn"
            onClick={handleDiscardDraft}
            title="Discard draft and reset fields"
          >
            Discard
          </button>
        </div>
      )}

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

      {/* Foreign Key Reference Section */}
      <div className="form-group reference-form-group">
        <label>Foreign Key Reference</label>
        <div className="attribute-toggles">
          <label className={`toggle-chip ${hasRelationship ? "is-active" : ""}`}>
            <input
              type="checkbox"
              checked={hasRelationship}
              onChange={(e) => handleToggleRelationship(e.target.checked)}
            />
            <Link2 size={12} />
            <span>Link as Foreign Key</span>
          </label>
        </div>

        {hasRelationship && (
          <div className="reference-config-box">
            <div className="reference-select-row">
              <div className="reference-field-col">
                <label htmlFor="ref-target-table" className="sub-label">Target Table</label>
                <select
                  id="ref-target-table"
                  value={targetTableName}
                  onChange={(e) => handleTargetTableChange(e.target.value)}
                  className="form-control form-select"
                  required
                >
                  <option value="" disabled>Select target table...</option>
                  {tables.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name} {t.name === tableName ? "(Self-reference)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="reference-field-col">
                <label htmlFor="ref-target-field" className="sub-label">Target Column</label>
                <select
                  id="ref-target-field"
                  value={targetFieldName}
                  onChange={(e) => handleTargetFieldChange(e.target.value)}
                  className="form-control form-select"
                  disabled={!targetTableName}
                  required
                >
                  <option value="" disabled>Select column...</option>
                  {targetTableFields.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name} ({f.type}){f.primaryKey ? " ★ PK" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="reference-field-col">
                <label htmlFor="ref-cardinality-select" className="sub-label">Relationship Cardinality</label>
                <select
                  id="ref-cardinality-select"
                  value={relType}
                  onChange={(e) => setRelType(e.target.value as ">" | "<" | "-" | "<>")}
                  className="form-control form-select"
                >
                  <option value="-">One-to-one ( - )</option>
                  <option value="<">One-to-many ( &lt; )</option>
                  <option value=">">Many-to-one ( &gt; )</option>
                  <option value="<>">Many-to-many ( &lt;&gt; )</option>
                </select>
              </div>
            </div>

            {targetTableName && targetFieldName && (
              <div className="reference-summary-bar">
                <div className="reference-connection-badge">
                  <div className="badge-field-item left">
                    <span className="modality-endpoint-role">THIS FIELD</span>
                    <code title={`${tableName}.${name || "new_field"}`}>
                      {tableName}.{name || "new_field"}
                    </code>
                    <button
                      type="button"
                      className={`ref-toggle-btn ${notNull || primaryKey ? "is-mandatory" : "is-optional"}`}
                      onClick={() => {
                        if (primaryKey) setPrimaryKey(false);
                        setNotNull(!notNull);
                      }}
                      title={`Click to switch: currently ${notNull || primaryKey ? "Mandatory (1)" : "Optional (0)"}`}
                    >
                      <span className="modality-symbol">{notNull || primaryKey ? "||" : "O|"}</span>
                      <span>{notNull || primaryKey ? "Mandatory" : "Optional"}</span>
                    </button>
                  </div>

                  <div className="ref-arrow-center">
                    <span className="ref-arrow-symbol">
                      {relType === ">" ? "→" : relType === "<" ? "←" : relType === "<>" ? "↔" : "—"}
                    </span>
                  </div>

                  <div className="badge-field-item right">
                    <span className="modality-endpoint-role">TARGET FIELD</span>
                    <code title={`${targetTableName}.${targetFieldName}`}>
                      {targetTableName}.{targetFieldName}
                    </code>
                    <button
                      type="button"
                      className={`ref-toggle-btn ${targetNotNull ? "is-mandatory" : "is-optional"}`}
                      onClick={() => setTargetNotNull(!targetNotNull)}
                      title={`Click to switch: currently ${targetNotNull ? "Mandatory (1)" : "Optional (0)"}`}
                    >
                      <span className="modality-symbol">{targetNotNull ? "||" : "O|"}</span>
                      <span>{targetNotNull ? "Mandatory" : "Optional"}</span>
                    </button>
                  </div>
                </div>
                {selectedTargetField && selectedTargetField.type !== type && (
                  <button
                    type="button"
                    className="match-type-btn"
                    onClick={() => setType(selectedTargetField.type)}
                    title={`Change data type to match target column "${selectedTargetField.type}"`}
                  >
                    <Sparkles size={11} />
                    <span>Match type: <code>{selectedTargetField.type}</code></span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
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
