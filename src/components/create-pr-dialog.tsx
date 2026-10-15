"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  X,
  GitPullRequest,
  GitMerge,
  Check,
  AlertCircle,
  ArrowLeftRight,
  ShieldCheck,
  UserCheck,
  CheckSquare,
  Square,
  MinusSquare,
  LoaderCircle,
  Layers,
  Palette,
  Table2,
  Columns,
  Link2,
  FileText,
} from "lucide-react";
import { computeSchemaDiff, type SchemaDiffItem } from "@/lib/diff";
import { ConfirmDialog } from "./confirm-dialog";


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
  onSuccess: (result?: { prId?: string; status?: string; isSyncUpstream?: boolean }) => void;
}

export type ChangeCategoryKey = "color" | "table" | "field" | "relation" | "remark";

export interface CategoryMeta {
  key: ChangeCategoryKey;
  label: string;
  tag: string;
  badgeClass: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { key: "color", label: "Colors", tag: "COLOR", badgeClass: "color" },
  { key: "table", label: "Tables", tag: "TABLE", badgeClass: "table" },
  { key: "field", label: "Fields", tag: "FIELD", badgeClass: "field" },
  { key: "relation", label: "Relations", tag: "RELATION", badgeClass: "relation" },
  { key: "remark", label: "Notes & Remarks", tag: "NOTE", badgeClass: "remark" },
];

export function getItemCategory(item: SchemaDiffItem): ChangeCategoryKey {
  if (item.changeType.startsWith("table_color")) return "color";
  if (item.changeType.startsWith("table_note") || item.changeType.startsWith("remark")) return "remark";
  if (item.changeType.startsWith("table_")) return "table";
  if (item.changeType.startsWith("field_")) return "field";
  if (item.changeType.startsWith("relation_")) return "relation";
  return "table";
}

export function CreatePRDialog({
  dialogRef,
  currentSchema,
  currentDbml,
  currentRemarks,
  currentUser: propUser,
  onSuccess,
}: PRDialogProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(propUser || null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [approverId, setApproverId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);


  const [canonicalSchema, setCanonicalSchema] = useState<any>(null);
  const [diffItems, setDiffItems] = useState<SchemaDiffItem[]>([]);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [direction, setDirection] = useState<"canonical_to_fork" | "fork_to_canonical">("canonical_to_fork");

  // Categorized selection filter tab
  const [selectedCategoryTab, setSelectedCategoryTab] = useState<"all" | ChangeCategoryKey>("all");

  const hasUserEditedTitle = useRef(false);

  // Fetch users and current session
  const initUsers = useCallback(async () => {
    try {
      const [usersRes, authRes] = await Promise.all([
        fetch("/api/users"),
        fetch("/api/auth"),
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
  }, []);

  useEffect(() => {
    initUsers();
  }, [initUsers]);

  // Update currentUser if prop changes
  useEffect(() => {
    if (propUser) setCurrentUser(propUser);
  }, [propUser]);

  // Listen to dialog open events to ensure fresh users and diff
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "attributes" && mutation.attributeName === "open") {
          if (dialog.open) {
            initUsers();
          }
        }
      }
    });

    observer.observe(dialog, { attributes: true });
    return () => observer.disconnect();
  }, [dialogRef, initUsers]);

  // Load canonical schema and compute specific diffs
  const loadDiff = useCallback(
    async (dir: "canonical_to_fork" | "fork_to_canonical" = direction) => {
      if (!currentSchema?.forked_from_id) return;
      setLoadingDiff(true);
      setError(null);

      try {
        // 1. Fetch canonical schema
        const [canonicalRes, canonicalRemarksRes] = await Promise.all([
          fetch(`/api/schemas/${currentSchema.forked_from_id}`),
          fetch(`/api/schemas/${currentSchema.forked_from_id}/remarks`),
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
        const diffs = computeSchemaDiff(baseDbml, compareDbml, baseRemarks, compareRemarks);

        setDiffItems(diffs);

        const sourceName = dir === "canonical_to_fork" ? canonicalData.name : currentSchema.name;
        const targetName = dir === "canonical_to_fork" ? currentSchema.name : canonicalData.name;
        const actionName = dir === "canonical_to_fork" ? "Sync" : "Propose";

        if (!hasUserEditedTitle.current) {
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
    },
    [currentSchema?.forked_from_id, currentSchema?.source_dbml, currentSchema?.name, currentDbml, currentRemarks, direction]
  );

  useEffect(() => {
    if (currentSchema?.forked_from_id) {
      loadDiff(direction);
    }
  }, [currentSchema?.id, currentSchema?.forked_from_id, direction, loadDiff]);

  function toggleDirection() {
    const nextDir = direction === "canonical_to_fork" ? "fork_to_canonical" : "canonical_to_fork";
    setDirection(nextDir);
  }

  // Filter approvers: exclude the PR creator so they don't self-approve if other reviewers exist
  const availableApprovers = users.filter((u) => {
    if (currentUser?.id && u.id === currentUser.id) {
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

  // --- Category Statistics & Actions ---
  const categoryStats = useMemo(() => {
    const stats: Record<ChangeCategoryKey, { total: number; selected: number }> = {
      color: { total: 0, selected: 0 },
      table: { total: 0, selected: 0 },
      field: { total: 0, selected: 0 },
      relation: { total: 0, selected: 0 },
      remark: { total: 0, selected: 0 },
    };

    diffItems.forEach((item) => {
      const cat = getItemCategory(item);
      stats[cat].total += 1;
      if (item.isIncluded) stats[cat].selected += 1;
    });

    return stats;
  }, [diffItems]);

  const activeCategories = useMemo(() => {
    return CATEGORIES.filter((c) => categoryStats[c.key].total > 0);
  }, [categoryStats]);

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

  function selectCategory(catKey: ChangeCategoryKey, include: boolean) {
    setDiffItems((prev) =>
      prev.map((item) => (getItemCategory(item) === catKey ? { ...item, isIncluded: include } : item))
    );
  }

  function toggleCategory(catKey: ChangeCategoryKey) {
    const stat = categoryStats[catKey];
    const willInclude = stat.selected !== stat.total;
    selectCategory(catKey, willInclude);
  }

  const isSyncUpstream = direction === "canonical_to_fork";
  const selectedCount = diffItems.filter((i) => i.isIncluded).length;


  // Group diff items by category for the grouped list view
  const groupedItems = useMemo(() => {
    const groups: { meta: CategoryMeta; items: SchemaDiffItem[] }[] = [];
    CATEGORIES.forEach((meta) => {
      const items = diffItems.filter((i) => getItemCategory(i) === meta.key);
      if (items.length > 0) {
        groups.push({ meta, items });
      }
    });
    return groups;
  }, [diffItems]);

  function handleInitiateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedCount === 0) {
      setError("Please select at least one change to include in this pull request.");
      return;
    }
    if (!isSyncUpstream && !approverId) {
      setError("Please select an approver.");
      return;
    }
    setError(null);
    setShowConfirm(true);
  }

  async function executeSubmitPR() {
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
          isIncluded: true,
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
          approverId: isSyncUpstream ? null : approverId,
          items: selectedItems,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to create pull request");
      }

      try {
        const channel = new BroadcastChannel("schema_user_channel");
        channel.postMessage({ type: "PR_CREATED", pr: data.pr, prId: data.prId, isSyncUpstream, status: data.status });
        channel.close();
      } catch {}

      setTitle("");
      setDescription("");
      hasUserEditedTitle.current = false;
      setShowConfirm(false);
      dialogRef.current?.close();
      onSuccess({ prId: data.prId, status: data.status, isSyncUpstream });
    } catch (err: any) {
      setError(err.message || "Failed to create PR");
    } finally {
      setBusy(false);
    }
  }


  // Render change item row
  function renderChangeItem(item: SchemaDiffItem) {
    const tagType =
      item.changeType.startsWith("table_add") ||
      item.changeType.startsWith("field_add") ||
      item.changeType.startsWith("relation_add")
        ? "add"
        : item.changeType.startsWith("table_delete") ||
          item.changeType.startsWith("field_delete") ||
          item.changeType.startsWith("relation_delete")
        ? "delete"
        : item.changeType.startsWith("remark")
        ? "remark"
        : item.changeType.startsWith("table_color")
        ? "color"
        : "modify";

    const tagLabel =
      item.changeType === "table_add"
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
  }

  if (!currentSchema) return null;

  return (
    <dialog
      ref={dialogRef as any}
      className="pr-dialog-shell"
      aria-labelledby="pr-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          e.stopPropagation();
          dialogRef.current?.close();
        }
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
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              dialogRef.current?.close();
            }}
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
          <div
            style={{
              padding: "10px 14px",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: "7px",
              color: "#b91c1c",
              fontSize: "12px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleInitiateSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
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
              onChange={(e) => {
                hasUserEditedTitle.current = true;
                setTitle(e.target.value);
              }}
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

          {/* Approver Selection - only required when proposing changes to canonical */}
          {!isSyncUpstream ? (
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
                    fontWeight: 500,
                  }}
                >
                  {availableApprovers.length === 0 ? (
                    <option value="" disabled>Loading users...</option>
                  ) : (
                    availableApprovers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} (@{u.username}){u.id === currentUser?.id ? " (You)" : ""}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <p style={{ fontSize: "11px", color: "var(--muted)", margin: "2px 0 0" }}>
                The selected admin will receive this pull request to review and approve the changes.
              </p>
            </div>
          ) : (
            <div
              style={{
                padding: "10px 14px",
                background: "var(--surface-subtle, #f8fafc)",
                border: "1px solid var(--border, #e2e8f0)",
                borderRadius: "8px",
                fontSize: "12px",
                color: "var(--muted, #64748b)",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <ShieldCheck size={16} color="var(--accent, #2563eb)" />
              <span>
                <strong>Sync upstream:</strong> Updates will be applied directly to your personal fork. No external approver required.
              </span>
            </div>
          )}


          {/* Categorized Changes Checklist */}
          <div className="pr-changes-card">
            {/* Header: Title, Counter & Global Actions */}
            <div className="pr-changes-header">
              <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <GitMerge size={14} color="var(--accent)" />
                Changes to Include ({selectedCount} of {diffItems.length} selected)
              </span>
              {diffItems.length > 0 && (
                <div className="pr-changes-actions">
                  <button type="button" className="pr-link-btn" onClick={selectAll}>
                    Select all
                  </button>
                  <span style={{ color: "var(--border)" }}>·</span>
                  <button type="button" className="pr-link-btn" onClick={deselectAll}>
                    Deselect all
                  </button>
                </div>
              )}
            </div>

            {/* Categorized Selection Bar */}
            {diffItems.length > 0 && activeCategories.length > 0 && (
              <div className="pr-category-toolbar">
                <div className="pr-category-pills">
                  {/* "All" Filter Pill */}
                  <div className={`pr-cat-pill-wrapper ${selectedCategoryTab === "all" ? "active" : ""}`}>
                    <button
                      type="button"
                      className="pr-cat-pill"
                      onClick={() => setSelectedCategoryTab("all")}
                      title="View all changes grouped by category"
                    >
                      <Layers size={12} style={{ color: "var(--muted)" }} />
                      <span>All</span>
                      <span className="pr-cat-count">
                        {selectedCount}/{diffItems.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`pr-cat-toggle-btn ${
                        selectedCount === diffItems.length
                          ? "checked"
                          : selectedCount > 0
                          ? "partial"
                          : ""
                      }`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (selectedCount === diffItems.length) {
                          deselectAll();
                        } else {
                          selectAll();
                        }
                      }}
                      title={
                        selectedCount === diffItems.length
                          ? "Deselect all changes"
                          : "Select all changes"
                      }
                    >
                      {selectedCount === diffItems.length ? <Check size={11} /> : selectedCount > 0 ? "–" : "+"}
                    </button>
                  </div>

                  {/* Individual Category Pills with 1-Click Select/Deselect */}
                  {activeCategories.map((cat) => {
                    const stats = categoryStats[cat.key];
                    const isAll = stats.total > 0 && stats.selected === stats.total;
                    const isPartial = stats.selected > 0 && stats.selected < stats.total;

                    return (
                      <div
                        key={cat.key}
                        className={`pr-cat-pill-wrapper ${selectedCategoryTab === cat.key ? "active" : ""}`}
                      >
                        <button
                          type="button"
                          className="pr-cat-pill"
                          onClick={() => setSelectedCategoryTab(cat.key)}
                          title={`Filter view to only ${cat.label}`}
                        >
                          <span className={`pr-change-tag ${cat.badgeClass}`} style={{ fontSize: "9px", padding: "1px 4px" }}>
                            {cat.tag}
                          </span>
                          <span>{cat.label}</span>
                          <span className="pr-cat-count">
                            {stats.selected}/{stats.total}
                          </span>
                        </button>
                        <button
                          type="button"
                          className={`pr-cat-toggle-btn ${isAll ? "checked" : isPartial ? "partial" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCategory(cat.key);
                          }}
                          title={
                            isAll
                              ? `Deselect all ${cat.label}`
                              : `Select all ${cat.label} (${stats.selected}/${stats.total} selected)`
                          }
                        >
                          {isAll ? <Check size={11} /> : isPartial ? "–" : "+"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* List Body */}
            {loadingDiff && diffItems.length === 0 ? (
              <div className="pr-changes-empty">
                <LoaderCircle size={18} className="spin" style={{ margin: "0 auto 8px", display: "block", color: "var(--accent)" }} />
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
                {selectedCategoryTab === "all" ? (
                  // Grouped by Category
                  groupedItems.map((group) => {
                    const stats = categoryStats[group.meta.key];
                    const isAll = stats.total > 0 && stats.selected === stats.total;
                    const isPartial = stats.selected > 0 && stats.selected < stats.total;

                    return (
                      <div key={group.meta.key} className="pr-category-group">
                        <div className="pr-category-section-header">
                          <div className="pr-category-section-left">
                            <input
                              type="checkbox"
                              className="pr-change-checkbox"
                              checked={isAll}
                              ref={(el) => {
                                if (el) el.indeterminate = isPartial;
                              }}
                              onChange={() => toggleCategory(group.meta.key)}
                              title={`Toggle all ${group.meta.label}`}
                            />
                            <span className={`pr-change-tag ${group.meta.badgeClass}`} style={{ fontSize: "9px", padding: "1px 5px" }}>
                              {group.meta.tag}
                            </span>
                            <span>
                              {group.meta.label} ({stats.selected} of {stats.total} selected)
                            </span>
                          </div>
                          <div className="pr-category-section-actions">
                            <button
                              type="button"
                              className="pr-link-btn"
                              onClick={() => selectCategory(group.meta.key, true)}
                            >
                              Select all
                            </button>
                            <span style={{ color: "var(--border)" }}>·</span>
                            <button
                              type="button"
                              className="pr-link-btn"
                              onClick={() => selectCategory(group.meta.key, false)}
                            >
                              Deselect
                            </button>
                          </div>
                        </div>
                        {group.items.map((item) => renderChangeItem(item))}
                      </div>
                    );
                  })
                ) : (
                  // Filtered by specific category tab
                  diffItems
                    .filter((item) => getItemCategory(item) === selectedCategoryTab)
                    .map((item) => renderChangeItem(item))
                )}
              </div>
            )}
          </div>

          {/* Dialog Footer */}
          <div className="dialog-footer" style={{ marginTop: "6px" }}>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                dialogRef.current?.close();
              }}
              className="button secondary"
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || selectedCount === 0 || (!isSyncUpstream && !approverId)}
              className="button button-pr"
            >
              <GitPullRequest size={14} />
              <span>
                {busy
                  ? (isSyncUpstream ? "Syncing upstream..." : "Submitting PR...")
                  : isSyncUpstream
                  ? `Sync Upstream (${selectedCount} change${selectedCount === 1 ? "" : "s"})`
                  : `Submit Pull Request (${selectedCount} change${selectedCount === 1 ? "" : "s"})`}
              </span>
            </button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        isOpen={showConfirm}
        title={isSyncUpstream ? "Sync Upstream" : "Submit Pull Request"}
        message={
          isSyncUpstream ? (
            <>
              Sync <strong>{selectedCount} update{selectedCount === 1 ? "" : "s"}</strong> from <strong>{canonicalSchema?.name || "Canonical Schema"}</strong> into your personal fork?
            </>
          ) : (
            <>
              Submit pull request with <strong>{selectedCount} change{selectedCount === 1 ? "" : "s"}</strong> to <strong>{canonicalSchema?.name || "Canonical Schema"}</strong>?
            </>
          )
        }
        confirmLabel={isSyncUpstream ? "Sync Upstream" : "Submit PR"}
        cancelLabel="Cancel"
        variant="primary"
        loading={busy}
        onConfirm={executeSubmitPR}
        onCancel={() => setShowConfirm(false)}
      />
    </dialog>
  );
}
