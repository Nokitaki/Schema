import { useState, useEffect, useCallback } from "react";
import { X, GitPullRequest, GitMerge, Check, AlertCircle, ArrowRight, ArrowLeftRight, ShieldCheck, UserCheck } from "lucide-react";
import { computeSchemaDiff, type SchemaDiffItem } from "@/lib/diff";

interface User {
  id: string;
  name: string;
  username: string;
  role: string;
}

interface PRDialogProps {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  currentSchema: any;
  currentDbml?: string;
  currentRemarks?: Record<string, string>;
  currentUser?: { id: string; name: string; username: string } | null;
  onSuccess: () => void;
}

export function CreatePRDialog({
  dialogRef,
  currentSchema,
  currentDbml,
  currentRemarks,
  currentUser: propUser,
  onSuccess
}: PRDialogProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(propUser || null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [approverId, setApproverId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [canonicalSchema, setCanonicalSchema] = useState<any>(null);
  const [diffItems, setDiffItems] = useState<SchemaDiffItem[]>([]);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [direction, setDirection] = useState<"canonical_to_fork" | "fork_to_canonical">("canonical_to_fork");

  // Fetch users and current session on mount
  useEffect(() => {
    async function initUsers() {
      try {
        const [usersRes, authRes] = await Promise.all([
          fetch("/api/users"),
          fetch("/api/auth")
        ]);
        const usersData = await usersRes.json();
        const authData = await authRes.json();

        if (Array.isArray(usersData)) {
          setUsers(usersData);
        }
        if (authData?.user) {
          setCurrentUser(authData.user);
        }
      } catch (err) {
        console.error("Failed to load users:", err);
      }
    }
    initUsers();
  }, []);

  // Update currentUser if prop changes
  useEffect(() => {
    if (propUser) setCurrentUser(propUser);
  }, [propUser]);

  // Load canonical schema and compute specific diffs whenever currentSchema changes or direction switches
  const loadDiff = useCallback(async (dir: "canonical_to_fork" | "fork_to_canonical" = direction) => {
    if (!currentSchema?.forked_from_id) return;
    setLoadingDiff(true);
    setError(null);

    try {
      // 1. Fetch canonical schema
      const [canonicalRes, canonicalRemarksRes] = await Promise.all([
        fetch(`/api/schemas/${currentSchema.forked_from_id}`),
        fetch(`/api/schemas/${currentSchema.forked_from_id}/remarks`)
      ]);

      const canonicalData = await canonicalRes.json();
      const canonicalRemarksList = await canonicalRemarksRes.json();

      setCanonicalSchema(canonicalData);

      const canonicalRemarksMap: Record<string, string> = {};
      if (Array.isArray(canonicalRemarksList)) {
        canonicalRemarksList.forEach((r: any) => {
          const key = r.field_name ? `${r.table_name}.${r.field_name}` : r.table_name;
          canonicalRemarksMap[key] = r.remark;
        });
      }

      // 2. Determine base and compare based on direction
      const forkDbml = currentDbml !== undefined ? currentDbml : currentSchema.source_dbml;
      const forkRemarks = currentRemarks || {};

      const baseDbml = dir === "fork_to_canonical" ? canonicalData.source_dbml || "" : forkDbml || "";
      const compareDbml = dir === "fork_to_canonical" ? forkDbml || "" : canonicalData.source_dbml || "";
      const baseRemarks = dir === "fork_to_canonical" ? canonicalRemarksMap : forkRemarks;
      const compareRemarks = dir === "fork_to_canonical" ? forkRemarks : canonicalRemarksMap;

      // 3. Compute specific diffs
      const diffs = computeSchemaDiff(
        baseDbml,
        compareDbml,
        baseRemarks,
        compareRemarks
      );

      setDiffItems(diffs);

      const sourceName = dir === "canonical_to_fork" ? canonicalData.name : currentSchema.name;
      const targetName = dir === "canonical_to_fork" ? currentSchema.name : canonicalData.name;
      const actionName = dir === "canonical_to_fork" ? "Sync" : "Propose";

      if (!title || title.startsWith("Propose") || title.startsWith("Sync")) {
        if (diffs.length > 0) {
          setTitle(`${actionName} ${diffs.length} update${diffs.length === 1 ? "" : "s"} (${sourceName} → ${targetName})`);
        } else {
          setTitle(`${actionName} updates (${sourceName} → ${targetName})`);
        }
      }
    } catch (err: any) {
      console.error("Failed to compute diff:", err);
      setError("Unable to compute differences against canonical schema.");
    } finally {
      setLoadingDiff(false);
    }
  }, [currentSchema, currentDbml, currentRemarks, direction, title]);

  useEffect(() => {
    if (currentSchema?.forked_from_id) {
      loadDiff(direction);
    }
  }, [currentSchema?.id, currentSchema?.forked_from_id, direction, loadDiff]);

  function toggleDirection() {
    const nextDir = direction === "canonical_to_fork" ? "fork_to_canonical" : "canonical_to_fork";
    setDirection(nextDir);
  }

  // Filter approvers: exclude the PR creator so they don't self-approve
  const availableApprovers = users.filter((u) => {
    if (currentUser?.id && u.id === currentUser.id) {
      // Exclude self if other users exist
      return users.length <= 1;
    }
    return true;
  });

  // Auto-select first approver if none selected
  useEffect(() => {
    if (!approverId && availableApprovers.length > 0) {
      setApproverId(availableApprovers[0].id);
    }
  }, [approverId, availableApprovers]);

  function toggleItem(id: string) {
    setDiffItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isIncluded: !item.isIncluded } : item))
    );
  }

  function selectAll() {
    setDiffItems((prev) => prev.map((item) => ({ ...item, isIncluded: true })));
  }

  function deselectAll() {
    setDiffItems((prev) => prev.map((item) => ({ ...item, isIncluded: false })));
  }

  const selectedCount = diffItems.filter((i) => i.isIncluded).length;

  async function submitPR(e: React.FormEvent) {
    e.preventDefault();
    if (selectedCount === 0) {
      setError("Please select at least one change to include in this pull request.");
      return;
    }
    if (!approverId) {
      setError("Please select an approver.");
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const selectedItems = diffItems
        .filter((i) => i.isIncluded)
        .map((i) => ({
          changeType: i.changeType,
          targetIdentifier: i.targetIdentifier,
          oldValue: i.oldValue,
          newValue: i.newValue,
          isIncluded: true
        }));

      const sourceId = direction === "canonical_to_fork" ? currentSchema.forked_from_id : currentSchema.id;
      const targetId = direction === "canonical_to_fork" ? currentSchema.id : currentSchema.forked_from_id;

      const res = await fetch("/api/prs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceSchemaId: sourceId,
          targetSchemaId: targetId,
          title: title.trim(),
          description: description.trim(),
          approverId,
          items: selectedItems
        })
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to create pull request");
      }

      setTitle("");
      setDescription("");
      dialogRef.current?.close();
      onSuccess();
    } catch (err: any) {
      setError(err.message || "Failed to create PR");
    } finally {
      setBusy(false);
    }
  }

  if (!currentSchema) return null;

  return (
    <dialog
      ref={dialogRef as any}
      className="pr-dialog-shell"
      aria-labelledby="pr-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) dialogRef.current?.close();
      }}
    >
      <div className="pr-dialog-content">
        <div className="pr-dialog-header">
          <div className="pr-dialog-title-group">
            <div className="pr-dialog-icon">
              <GitPullRequest size={20} />
            </div>
            <div className="pr-dialog-title-text">
              <h2 id="pr-title">Create Pull Request</h2>
              <p>Propose your changes to be reviewed and merged into the target schema.</p>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close dialog"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={18} />
          </button>
        </div>

        {/* Dynamic Branch / Target visualization with Switch button */}
        <div className="pr-branch-summary">
          <div className="pr-branch-flow">
            <span style={{ color: "var(--muted)", marginRight: "2px" }}>Branch flow:</span>
            <span className={`pr-branch-pill ${direction === "canonical_to_fork" ? "base" : "compare"}`}>
              {direction === "canonical_to_fork" ? <ShieldCheck size={12} /> : <GitMerge size={12} />}
              {direction === "canonical_to_fork" ? canonicalSchema?.name || "Canonical Schema" : currentSchema?.name || "Your Fork"}
            </span>

            <button
              type="button"
              className="pr-swap-direction-btn"
              onClick={toggleDirection}
              title="Click to switch merge direction"
              aria-label="Switch merge direction"
            >
              <ArrowLeftRight size={13} />
              <span>Switch</span>
            </button>

            <span className={`pr-branch-pill ${direction === "canonical_to_fork" ? "compare" : "base"}`}>
              {direction === "canonical_to_fork" ? <GitMerge size={12} /> : <ShieldCheck size={12} />}
              {direction === "canonical_to_fork" ? currentSchema?.name || "Your Fork" : canonicalSchema?.name || "Canonical Schema"}
            </span>
          </div>

          <span className="pr-direction-badge">
            {direction === "canonical_to_fork" ? "Sync upstream" : "Propose changes"}
          </span>
        </div>

        {error && (
          <div style={{ padding: "10px 14px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "7px", color: "#b91c1c", fontSize: "12px", display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={submitPR} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {/* PR Title */}
          <div className="pr-form-group">
            <label className="pr-form-label">
              <span>Title</span>
              <small>Required</small>
            </label>
            <input
              required
              className="pr-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="E.g., Added User Settings table and updated fields"
            />
          </div>

          {/* Description */}
          <div className="pr-form-group">
            <label className="pr-form-label">
              <span>Description</span>
              <small>Optional</small>
            </label>
            <textarea
              className="pr-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what was changed, added, or why this modification is needed..."
            />
          </div>

          {/* Approver Selection */}
          <div className="pr-form-group">
            <label className="pr-form-label">
              <span style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                <UserCheck size={14} color="var(--accent)" />
                Select Approver (Reviewer)
              </span>
              <small>Admin approval required</small>
            </label>
            <div style={{ position: "relative" }}>
              <select
                required
                className="pr-select"
                value={approverId}
                onChange={(e) => setApproverId(e.target.value)}
                style={{
                  background: "#fff",
                  color: "#263c33",
                  fontSize: "13px",
                  fontWeight: 500
                }}
              >
                {availableApprovers.length === 0 ? (
                  <option value="" disabled>Loading users...</option>
                ) : (
                  availableApprovers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} (@{u.username}) {u.id === currentUser?.id ? "(You)" : "— Admin Reviewer"}
                    </option>
                  ))
                )}
              </select>
            </div>
            <p style={{ fontSize: "11px", color: "var(--muted)", margin: "2px 0 0" }}>
              The selected admin will receive this pull request to review and approve the changes.
            </p>
          </div>

          {/* Specific Changes Checklist */}
          <div className="pr-changes-card">
            <div className="pr-changes-header">
              <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <GitMerge size={14} color="var(--accent)" />
                Changes to Include ({selectedCount} of {diffItems.length} selected)
              </span>
              {diffItems.length > 0 && (
                <div className="pr-changes-actions">
                  <button type="button" className="pr-link-btn" onClick={selectAll}>Select all</button>
                  <span style={{ color: "var(--border)" }}>·</span>
                  <button type="button" className="pr-link-btn" onClick={deselectAll}>Deselect all</button>
                </div>
              )}
            </div>

            {loadingDiff ? (
              <div className="pr-changes-empty">
                <span>Analyzing schema changes...</span>
              </div>
            ) : diffItems.length === 0 ? (
              <div className="pr-changes-empty">
                <AlertCircle size={24} style={{ color: "var(--muted)", margin: "0 auto 8px", display: "block" }} />
                <strong style={{ display: "block", color: "var(--text)", marginBottom: "4px" }}>
                  No changes detected
                </strong>
                <span>
                  Your fork is currently identical to the canonical schema. Make edits in the DBML editor or add remarks to propose changes.
                </span>
              </div>
            ) : (
              <div className="pr-changes-list">
                {diffItems.map((item) => {
                  const tagType = item.changeType.startsWith("table_add") || item.changeType.startsWith("field_add") || item.changeType.startsWith("relation_add")
                    ? "add"
                    : item.changeType.startsWith("table_delete") || item.changeType.startsWith("field_delete") || item.changeType.startsWith("relation_delete")
                    ? "delete"
                    : item.changeType.startsWith("remark")
                    ? "remark"
                    : item.changeType.startsWith("table_color")
                    ? "color"
                    : "modify";

                  const tagLabel = item.changeType === "table_add"
                    ? "+ Table"
                    : item.changeType === "table_delete"
                    ? "- Table"
                    : item.changeType === "field_add"
                    ? "+ Field"
                    : item.changeType === "field_delete"
                    ? "- Field"
                    : item.changeType === "field_modify"
                    ? "~ Field"
                    : item.changeType === "table_color"
                    ? "Color"
                    : item.changeType === "table_note"
                    ? "Note"
                    : item.changeType === "relation_add"
                    ? "+ Link"
                    : item.changeType === "relation_delete"
                    ? "- Link"
                    : item.changeType === "remark_change"
                    ? "Remark"
                    : "Update";

                  return (
                    <div
                      key={item.id}
                      className={`pr-change-item ${item.isIncluded ? "" : "is-excluded"}`}
                      onClick={() => toggleItem(item.id)}
                    >
                      <input
                        type="checkbox"
                        className="pr-change-checkbox"
                        checked={item.isIncluded}
                        onChange={() => toggleItem(item.id)}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <div className="pr-change-content">
                        <div className="pr-change-top">
                          <span className={`pr-change-tag ${tagType}`}>{tagLabel}</span>
                          <span className="pr-change-target">{item.targetIdentifier}</span>
                        </div>
                        <div className="pr-change-detail">{item.detail}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dialog Footer */}
          <div className="dialog-footer" style={{ marginTop: "6px" }}>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="button secondary"
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || selectedCount === 0 || !approverId}
              className="button button-pr"
            >
              <GitPullRequest size={14} />
              <span>
                {busy
                  ? "Submitting PR..."
                  : `Submit Pull Request (${selectedCount} change${selectedCount === 1 ? "" : "s"})`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
