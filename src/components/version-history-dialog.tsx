"use client";

import { useEffect, useState, type RefObject } from "react";
import {
  AlertTriangle,
  Bookmark,
  Check,
  Clock,
  Download,
  FileCode2,
  History,
  RotateCcw,
  Table2,
  Tag,
  Trash2,
  X,
  Plus,
} from "lucide-react";

export interface VersionItem {
  id: string;
  schema_id: string;
  version_number: number;
  name: string | null;
  description: string;
  source_dbml: string;
  layout_positions: string | null;
  pinned_tables: string | null;
  created_by: string | null;
  created_by_name?: string | null;
  is_manual: boolean;
  created_at: string;
  table_count?: number;
  char_count?: number;
}

export interface VersionHistoryDialogProps {
  dialogRef: RefObject<HTMLDialogElement | null>;
  schemaId: string | null;
  schemaName: string;
  currentSource: string;
  currentPositions?: any;
  currentPinned?: any;
  isOpen?: boolean;
  versionTrigger?: number;
  onRestoreVersion: (restored: {
    source_dbml: string;
    layout_positions: any;
    pinned_tables: any;
    version_number: number;
    version_name: string | null;
  }) => void;
  onClose: () => void;
  onVersionCreated?: (createdVersion?: any) => void;
}

export function VersionHistoryDialog({
  dialogRef,
  schemaId,
  schemaName,
  currentSource,
  currentPositions,
  currentPinned,
  isOpen = false,
  versionTrigger = 0,
  onRestoreVersion,
  onClose,
  onVersionCreated,
}: VersionHistoryDialogProps) {
  const [versions, setVersions] = useState<VersionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<VersionItem | null>(null);
  const [filter, setFilter] = useState<"all" | "milestones">("all");
  const [isRestoring, setIsRestoring] = useState(false);
  const [showConfirmRestore, setShowConfirmRestore] = useState(false);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  // Manual naming state
  const [showNameModal, setShowNameModal] = useState(false);
  const [milestoneName, setMilestoneName] = useState("");
  const [milestoneDesc, setMilestoneDesc] = useState("");
  const [isSavingMilestone, setIsSavingMilestone] = useState(false);

  // Reset all backups state
  const [showConfirmResetAll, setShowConfirmResetAll] = useState(false);
  const [isResettingAll, setIsResettingAll] = useState(false);

  const fetchVersions = async (silent = false) => {
    if (!schemaId) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/schemas/${schemaId}/versions`);
      if (!res.ok) throw new Error("Failed to fetch version history");
      const data = await res.json();
      const list: VersionItem[] = data.versions || [];
      setVersions(list);
      setSelectedVersion((current) => {
        if (!current && list.length > 0) return list[0];
        if (current) {
          const matching = list.find((v) => v.id === current.id);
          return matching || list[0] || null;
        }
        return null;
      });
    } catch (err: any) {
      if (!silent) setError(err.message || "Failed to load versions");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Immediate reactive trigger on schemaId, isOpen, or versionTrigger changes
  useEffect(() => {
    if (schemaId) {
      fetchVersions(false);
    }
  }, [schemaId, versionTrigger, isOpen]);

  // Real-time broadcast channel to react instantly across components / tabs
  useEffect(() => {
    if (typeof window === "undefined" || !("BroadcastChannel" in window) || !schemaId) return;
    const bc = new BroadcastChannel("schema_version_events");
    bc.onmessage = (event) => {
      if (event.data?.schemaId === schemaId) {
        if (event.data?.type === "VERSIONS_RESET" && event.data?.version) {
          const v = event.data.version;
          setVersions([v]);
          setSelectedVersion(v);
        } else if (event.data?.version) {
          const v = event.data.version;
          setJustAddedId(v.id);
          setTimeout(() => setJustAddedId(null), 3500);
          setVersions((prev) => [v, ...prev.filter((item) => item.id !== v.id)]);
        }
        void fetchVersions(true);
      }
    };
    return () => {
      bc.close();
    };
  }, [schemaId]);

  // Live auto-refresh polling while dialog is open
  useEffect(() => {
    if (!isOpen || !schemaId) return;
    const interval = setInterval(() => {
      fetchVersions(true);
    }, 3000);
    return () => clearInterval(interval);
  }, [isOpen, schemaId]);

  const handleSaveMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schemaId || !milestoneName.trim()) return;
    setIsSavingMilestone(true);
    try {
      const res = await fetch(`/api/schemas/${schemaId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: milestoneName.trim(),
          description: milestoneDesc.trim() || "User-saved milestone version",
          source_dbml: currentSource,
          layout_positions: typeof currentPositions === "string" ? currentPositions : JSON.stringify(currentPositions || {}),
          pinned_tables: typeof currentPinned === "string" ? currentPinned : JSON.stringify(currentPinned || {}),
          is_manual: true,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to save milestone");
      }
      const data = await res.json();
      const newVersion = data.version;

      setMilestoneName("");
      setMilestoneDesc("");
      setShowNameModal(false);

      if (newVersion) {
        setJustAddedId(newVersion.id);
        setTimeout(() => setJustAddedId(null), 3500);
        setVersions((prev) => [newVersion, ...prev.filter((v) => v.id !== newVersion.id)]);
        setSelectedVersion(newVersion);

        // Broadcast to parent workspace and other tabs immediately
        if (typeof window !== "undefined" && "BroadcastChannel" in window) {
          try {
            const bc = new BroadcastChannel("schema_version_events");
            bc.postMessage({ type: "VERSION_CREATED", schemaId, version: newVersion });
            bc.close();
          } catch {}
        }
      }
      await fetchVersions(true);
      onVersionCreated?.(newVersion);
    } catch (err: any) {
      alert(err.message || "Could not save milestone");
    } finally {
      setIsSavingMilestone(false);
    }
  };

  const handleRestore = async () => {
    if (!schemaId || !selectedVersion) return;
    setIsRestoring(true);
    try {
      const res = await fetch(`/api/schemas/${schemaId}/versions/${selectedVersion.id}/restore`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to restore version");
      }
      const data = await res.json();
      let positions = {};
      let pinned = {};
      try {
        if (selectedVersion.layout_positions) {
          positions = typeof selectedVersion.layout_positions === "string"
            ? JSON.parse(selectedVersion.layout_positions)
            : selectedVersion.layout_positions;
        }
      } catch {}
      try {
        if (selectedVersion.pinned_tables) {
          pinned = typeof selectedVersion.pinned_tables === "string"
            ? JSON.parse(selectedVersion.pinned_tables)
            : selectedVersion.pinned_tables;
        }
      } catch {}

      onRestoreVersion({
        source_dbml: selectedVersion.source_dbml,
        layout_positions: positions,
        pinned_tables: pinned,
        version_number: selectedVersion.version_number,
        version_name: selectedVersion.name,
      });

      setShowConfirmRestore(false);
      dialogRef.current?.close();
      onClose();
    } catch (err: any) {
      alert(err.message || "Could not restore this version");
    } finally {
      setIsRestoring(false);
    }
  };

  const handleResetAllBackups = async () => {
    if (!schemaId) return;
    setIsResettingAll(true);
    try {
      const res = await fetch(`/api/schemas/${schemaId}/versions`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to remove backups");
      }
      const data = await res.json();
      setShowConfirmResetAll(false);

      const newBaseline = data.baseline;
      if (newBaseline) {
        setVersions([newBaseline]);
        setSelectedVersion(newBaseline);
      } else {
        setVersions([]);
        setSelectedVersion(null);
      }

      // Broadcast reset event to parent workspace and other tabs
      if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        try {
          const bc = new BroadcastChannel("schema_version_events");
          bc.postMessage({ type: "VERSIONS_RESET", schemaId, version: newBaseline });
          bc.close();
        } catch {}
      }

      onVersionCreated?.(newBaseline);
    } catch (err: any) {
      alert(err.message || "Could not reset backups");
    } finally {
      setIsResettingAll(false);
    }
  };

  const handleDownloadDbml = () => {
    if (!selectedVersion) return;
    const blob = new Blob([selectedVersion.source_dbml], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${schemaName.replace(/\s+/g, "_")}_v${selectedVersion.version_number}.dbml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredVersions = versions.filter((v) => {
    if (filter === "milestones") return v.is_manual || Boolean(v.name);
    return true;
  });

  const formatDate = (isoStr: string) => {
    try {
      const date = new Date(isoStr);
      return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(date);
    } catch {
      return isoStr;
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="version-history-dialog"
      aria-labelledby="version-history-title"
      onCancel={() => {
        onClose();
      }}
      onClose={() => {
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          dialogRef.current?.close();
          onClose();
        }
      }}
    >
      <div className="version-dialog-container">
        {/* Top Header */}
        <div className="version-dialog-header">
          <div className="version-header-left">
            <span className="version-header-icon">
              <History size={18} />
            </span>
            <div>
              <h2 id="version-history-title">Version History & Backups</h2>
              <span className="version-header-subtitle">
                <span>{schemaName} · {versions.length} total versions recorded</span>
                <span className="version-live-badge">
                  <span className="version-live-dot" />
                  Live Sync
                </span>
              </span>
            </div>
          </div>
          <div className="version-header-right">
            <button
              type="button"
              className="button secondary small"
              onClick={() => setShowNameModal(true)}
              title="Save a permanent named milestone version"
            >
              <Bookmark size={13} />
              <span>Name Current Version</span>
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => {
                dialogRef.current?.close();
                onClose();
              }}
              aria-label="Close version history"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Modal Body: Two-panel master-detail */}
        <div className="version-dialog-body">
          {/* Left Panel: Versions Timeline */}
          <aside className="version-timeline-pane">
            <div className="version-filter-bar">
              <div className="version-filter-pills">
                <button
                  type="button"
                  className={`version-pill ${filter === "all" ? "active" : ""}`}
                  onClick={() => setFilter("all")}
                >
                  All ({versions.length})
                </button>
                <button
                  type="button"
                  className={`version-pill ${filter === "milestones" ? "active" : ""}`}
                  onClick={() => setFilter("milestones")}
                >
                  Milestones ({versions.filter((v) => v.is_manual || v.name).length})
                </button>
              </div>
              {versions.length > 0 && (
                <button
                  type="button"
                  className="version-reset-all-btn"
                  onClick={() => setShowConfirmResetAll(true)}
                  title="Remove all backup versions and reset to clean baseline"
                >
                  <Trash2 size={12} />
                  <span>Reset All</span>
                </button>
              )}
            </div>

            <div className="version-timeline-list">
              {loading && versions.length === 0 ? (
                <div className="version-empty-state">Loading version history…</div>
              ) : filteredVersions.length === 0 ? (
                <div className="version-empty-state">
                  No versions match this filter.
                </div>
              ) : (
                filteredVersions.map((v, idx) => {
                  const isSelected = selectedVersion?.id === v.id;
                  const isLatest = idx === 0 && filter === "all";
                  const isJustAdded = justAddedId === v.id;
                  return (
                    <div
                      key={v.id}
                      className={`version-item-card ${isSelected ? "is-selected" : ""} ${isJustAdded ? "just-added" : ""}`}
                      onClick={() => setSelectedVersion(v)}
                    >
                      <div className="version-item-header">
                        <span className="version-tag-number">
                          v{v.version_number}
                        </span>
                        {isLatest && (
                          <span className="version-current-badge">Latest</span>
                        )}
                        {isJustAdded && (
                          <span className="version-just-added-badge">New</span>
                        )}
                        {v.is_manual && (
                          <span className="version-milestone-badge">
                            <Tag size={10} /> Milestone
                          </span>
                        )}
                      </div>
                      <div className="version-item-title">
                        {v.name || v.description}
                      </div>
                      <div className="version-item-meta">
                        <span className="version-meta-time">
                          <Clock size={11} /> {formatDate(v.created_at)}
                        </span>
                        {v.created_by_name && (
                          <span className="version-meta-user">
                            by {v.created_by_name}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Panel: Selected Version Preview & Actions */}
          <main className="version-preview-pane">
            {selectedVersion ? (
              <div className="version-preview-content">
                {/* Preview Header */}
                <div className="version-preview-header">
                  <div>
                    <div className="version-preview-headline">
                      <h3>
                        {selectedVersion.name || `Version #${selectedVersion.version_number}`}
                      </h3>
                      <span className="version-num-pill">
                        #{selectedVersion.version_number}
                      </span>
                    </div>
                    <p className="version-preview-subtext">
                      {selectedVersion.description}
                    </p>
                    <div className="version-preview-metrics">
                      <span className="metric-tag">
                        <Table2 size={12} /> {selectedVersion.table_count ?? "—"} tables
                      </span>
                      <span className="metric-tag">
                        <Clock size={12} /> {formatDate(selectedVersion.created_at)}
                      </span>
                      {selectedVersion.created_by_name && (
                        <span className="metric-tag">
                          Author: {selectedVersion.created_by_name}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="version-preview-actions">
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={handleDownloadDbml}
                      title="Download this historical version as .dbml"
                    >
                      <Download size={13} />
                      <span>Export DBML</span>
                    </button>
                    <button
                      type="button"
                      className="button primary small restore-btn"
                      onClick={() => setShowConfirmRestore(true)}
                    >
                      <RotateCcw size={13} />
                      <span>Restore This Version</span>
                    </button>
                  </div>
                </div>

                {/* Confirm Restore Banner */}
                {showConfirmRestore && (
                  <div className="version-restore-confirm-box">
                    <div className="confirm-restore-text">
                      <AlertTriangle size={16} className="confirm-icon" />
                      <div>
                        <strong>Restore to Version #{selectedVersion.version_number}?</strong>
                        <p>
                          Your current diagram will be replaced with this version.
                          A safety backup of your current active state will be automatically created first.
                        </p>
                      </div>
                    </div>
                    <div className="confirm-restore-buttons">
                      <button
                        type="button"
                        className="button secondary small"
                        disabled={isRestoring}
                        onClick={() => setShowConfirmRestore(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="button primary small"
                        disabled={isRestoring}
                        onClick={handleRestore}
                      >
                        {isRestoring ? "Restoring…" : "Confirm & Restore"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Source DBML Code Box */}
                <div className="version-code-container">
                  <div className="version-code-header">
                    <span>
                      <FileCode2 size={13} /> DBML Source Preview ({selectedVersion.source_dbml.length} chars)
                    </span>
                  </div>
                  <pre className="version-code-display">
                    <code>{selectedVersion.source_dbml}</code>
                  </pre>
                </div>
              </div>
            ) : (
              <div className="version-empty-preview">
                Select a version on the left to preview its schema and restore.
              </div>
            )}
          </main>
        </div>

        {/* Milestone Name Form Dialog (Sub-modal) */}
        {showNameModal && (
          <div className="milestone-name-overlay">
            <div className="milestone-name-card">
              <div className="milestone-card-header">
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Bookmark size={16} color="var(--accent)" />
                  <h4>Name Current Version</h4>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setShowNameModal(false)}
                >
                  <X size={15} />
                </button>
              </div>
              <form onSubmit={handleSaveMilestone} className="milestone-form">
                <p className="milestone-form-subtext">
                  Give the current state a named milestone (e.g. &ldquo;Release 1.0 Baseline&rdquo;).
                  Milestones are permanently preserved in the timeline.
                </p>
                <div className="form-group">
                  <label htmlFor="milestone-name-input">Version Milestone Name</label>
                  <input
                    id="milestone-name-input"
                    type="text"
                    className="form-control"
                    placeholder="e.g. Sprint 2 Prototype, v1.0 Baseline"
                    value={milestoneName}
                    onChange={(e) => setMilestoneName(e.target.value)}
                    required
                    autoFocus
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="milestone-desc-input">Description / Notes (Optional)</label>
                  <textarea
                    id="milestone-desc-input"
                    className="form-control"
                    rows={2}
                    placeholder="Key changes or notes about this milestone…"
                    value={milestoneDesc}
                    onChange={(e) => setMilestoneDesc(e.target.value)}
                  />
                </div>
                <div className="milestone-form-actions">
                  <button
                    type="button"
                    className="button secondary small"
                    onClick={() => setShowNameModal(false)}
                    disabled={isSavingMilestone}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="button primary small"
                    disabled={isSavingMilestone || !milestoneName.trim()}
                  >
                    {isSavingMilestone ? "Saving…" : "Save Milestone"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Reset All Backups Confirmation Modal */}
        {showConfirmResetAll && (
          <div className="milestone-name-overlay" onClick={() => setShowConfirmResetAll(false)}>
            <div className="milestone-name-card danger-card" onClick={(e) => e.stopPropagation()}>
              <div className="milestone-card-header">
                <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#dc2626" }}>
                  <AlertTriangle size={17} />
                  <h4>Reset All Backups?</h4>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setShowConfirmResetAll(false)}
                >
                  <X size={15} />
                </button>
              </div>
              <p className="milestone-form-subtext">
                This will delete all {versions.length} backup snapshots and versions for <strong>{schemaName}</strong> and restart history from a fresh <strong>v1.0 Baseline</strong>.
                <br /><br />
                This action cannot be undone. Are you sure you want to proceed?
              </p>
              <div className="milestone-form-actions">
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => setShowConfirmResetAll(false)}
                  disabled={isResettingAll}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button small danger-btn"
                  onClick={handleResetAllBackups}
                  disabled={isResettingAll}
                >
                  {isResettingAll ? "Removing…" : "Yes, Reset All Backups"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
