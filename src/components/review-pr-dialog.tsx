"use client";

import { useEffect, useState } from "react";
import { 
  GitPullRequest, 
  Check, 
  X, 
  Clock, 
  ArrowRight, 
  User, 
  AlertCircle, 
  CheckCircle2, 
  XCircle, 
  LoaderCircle,
  FileCode2,
  Table2,
  KeyRound,
  MessageSquareText,
} from "lucide-react";
import { ConfirmDialog } from "./confirm-dialog";


interface PullRequestItem {
  id: string;
  change_type: string;
  target_identifier: string;
  old_value: string | null;
  new_value: string | null;
  is_included: number;
}

interface PullRequestDetail {
  id: string;
  title: string;
  description: string;
  source_schema_id: string;
  target_schema_id: string;
  creator_id: string;
  approver_id: string | null;
  status: "open" | "approved" | "rejected" | "closed";
  created_at: string;
  reviewed_at: string | null;
  creator_name: string;
  creator_username: string;
  approver_name: string | null;
  approver_username: string | null;
  source_name: string;
  source_dbml: string;
  target_name: string;
  target_dbml: string;
  items: PullRequestItem[];
}

export function ReviewPRDialog({
  dialogRef,
  prId,
  currentUser,
  onClose,
  onMerged
}: {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  prId: string | null;
  currentUser: any;
  onClose: () => void;
  onMerged?: (outcome?: "approved" | "rejected", prId?: string) => void;
}) {
  const [pr, setPr] = useState<PullRequestDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRejectConfirm, setShowRejectConfirm] = useState(false);


  useEffect(() => {
    if (!prId) {
      setPr(null);
      return;
    }

    async function fetchPR() {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`/api/prs/${prId}`);
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        setPr(data);
      } catch (err: any) {
        setError(err.message || "Failed to load PR details");
      } finally {
        setLoading(false);
      }
    }

    fetchPR();
  }, [prId]);

  async function handleToggleItem(itemId: string, currentVal: number) {
    if (!pr || pr.status !== "open") return;
    const nextVal = currentVal ? 0 : 1;

    setPr(prev => prev ? {
      ...prev,
      items: prev.items.map(it => it.id === itemId ? { ...it, is_included: nextVal } : it)
    } : null);

    await fetch(`/api/prs/${pr.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ id: itemId, is_included: nextVal === 1 }]
      })
    });
  }

  async function handleMerge() {
    if (!pr) return;
    try {
      setSubmitting(true);
      setError(null);
      const res = await fetch(`/api/prs/${pr.id}/merge`, { method: "POST" });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      setPr(prev => prev ? { ...prev, status: "approved" } : null);
      try {
        const channel = new BroadcastChannel("schema_user_channel");
        channel.postMessage({ type: "PR_UPDATED", prId: pr.id, status: "approved" });
        channel.close();
      } catch {}
      if (onMerged) onMerged("approved", pr.id);
      dialogRef.current?.close();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to merge PR");
      setSubmitting(false);
    }
  }

  async function executeReject() {
    if (!pr) return;
    try {
      setSubmitting(true);
      setError(null);
      const res = await fetch(`/api/prs/${pr.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "rejected" })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      setPr(prev => prev ? { ...prev, status: "rejected" } : null);
      try {
        const channel = new BroadcastChannel("schema_user_channel");
        channel.postMessage({ type: "PR_UPDATED", prId: pr.id, status: "rejected" });
        channel.close();
      } catch {}
      if (onMerged) onMerged("rejected", pr.id);
      dialogRef.current?.close();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to reject PR");
      setSubmitting(false);
    }
  }


  const isAdmin = currentUser?.role === "admin";
  const isApprover = pr?.approver_id === currentUser?.id;
  const canReview = pr?.status === "open" && (isApprover || isAdmin);

  function getChangeIcon(type: string) {
    if (type.includes("table")) return <Table2 size={13} />;
    if (type.includes("field")) return <KeyRound size={13} />;
    if (type.includes("remark") || type.includes("note")) return <MessageSquareText size={13} />;
    return <FileCode2 size={13} />;
  }

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog pr-dialog"
      aria-labelledby="review-pr-title"
      style={{ maxWidth: "620px", width: "95vw", padding: 0, borderRadius: "12px", overflow: "hidden" }}
    >
      <div className="dialog-content" style={{ padding: "24px" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ background: "var(--accent-subtle)", padding: "7px", borderRadius: "8px", color: "var(--accent)" }}>
              <GitPullRequest size={18} />
            </div>
            <div>
              <h2 id="review-pr-title" style={{ fontSize: "17px", fontWeight: 600, color: "var(--text)", margin: 0 }}>
                {pr?.title || "Pull Request Details"}
              </h2>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px", fontSize: "12px", color: "var(--muted)" }}>
                <span>Proposed by <strong>@{pr?.creator_username}</strong></span>
                {pr?.approver_username && (
                  <>
                    <span>·</span>
                    <span>Assigned to <strong>@{pr.approver_username}</strong></span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            className="icon-button"
            onClick={() => {
              dialogRef.current?.close();
              onClose();
            }}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--muted)" }}>
            <LoaderCircle size={22} className="spin" style={{ margin: "0 auto 8px" }} />
            <p style={{ fontSize: "13px" }}>Loading pull request details…</p>
          </div>
        ) : error ? (
          <div style={{ padding: "16px", background: "#fef2f2", color: "#b91c1c", borderRadius: "8px", fontSize: "13px", display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        ) : pr ? (
          <>
            {/* Branches Card */}
            <div style={{ background: "var(--surface-subtle)", border: "1px solid var(--border)", borderRadius: "8px", padding: "12px 16px", marginBottom: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{ fontWeight: 600, color: "var(--text)" }}>{pr.source_name}</span>
                  <ArrowRight size={13} style={{ color: "var(--muted)" }} />
                  <span style={{ fontWeight: 600, color: "var(--accent)" }}>{pr.target_name}</span>
                </div>
                <div>
                  {pr.status === "open" && (
                    <span style={{ background: "#e0f2fe", color: "#0369a1", padding: "2px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 600 }}>
                      OPEN
                    </span>
                  )}
                  {pr.status === "approved" && (
                    <span style={{ background: "#dcfce7", color: "#15803d", padding: "2px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 600 }}>
                      MERGED
                    </span>
                  )}
                  {pr.status === "rejected" && (
                    <span style={{ background: "#fee2e2", color: "#b91c1c", padding: "2px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 600 }}>
                      REJECTED
                    </span>
                  )}
                </div>
              </div>

              {pr.description && (
                <p style={{ margin: "10px 0 0", fontSize: "12px", color: "var(--muted)", lineHeight: 1.4, borderTop: "1px dashed var(--border)", paddingTop: "8px" }}>
                  {pr.description}
                </p>
              )}
            </div>

            {/* Proposed Changes Checklist */}
            <div style={{ marginBottom: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <span style={{ fontSize: "12px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--muted)" }}>
                  Changes Included ({pr.items.filter(i => i.is_included === 1).length} of {pr.items.length})
                </span>
                {pr.status === "open" && (
                  <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                    {canReview ? "Review items to merge" : "View-only mode"}
                  </span>
                )}
              </div>

              <div style={{ border: "1px solid var(--border)", borderRadius: "8px", maxHeight: "240px", overflowY: "auto", background: "white" }}>
                {pr.items.length === 0 ? (
                  <div style={{ padding: "16px", textAlign: "center", color: "var(--muted)", fontSize: "12px" }}>
                    No specific change items listed.
                  </div>
                ) : (
                  pr.items.map(item => (
                    <div
                      key={item.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "8px 12px",
                        borderBottom: "1px solid #f0f3ee",
                        fontSize: "12px"
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={item.is_included === 1}
                        disabled={!canReview}
                        onChange={() => handleToggleItem(item.id, item.is_included)}
                        style={{ cursor: canReview ? "pointer" : "default" }}
                      />
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--muted)" }}>
                        {getChangeIcon(item.change_type)}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <strong style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: item.is_included ? "var(--text)" : "var(--muted)" }}>
                          {item.target_identifier}
                        </strong>
                        <span style={{ marginLeft: "6px", fontSize: "11px", color: "var(--muted)" }}>
                          ({item.change_type.replace(/_/g, " ")})
                        </span>
                      </div>
                      {item.new_value && (
                        <span style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--accent)", background: "var(--accent-subtle)", padding: "1px 5px", borderRadius: "3px" }}>
                          {item.new_value}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Action Bar */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border)", paddingTop: "16px" }}>
              <div>
                {!canReview && pr.status === "open" && (
                  <span style={{ fontSize: "11px", color: "var(--muted)", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Clock size={12} /> {pr.approver_username ? `Only @${pr.approver_username} or Admin can merge` : "Only Admin can merge"}
                  </span>
                )}
                {pr.status === "approved" && (
                  <span style={{ fontSize: "12px", color: "#15803d", display: "flex", alignItems: "center", gap: "5px", fontWeight: 500 }}>
                    <CheckCircle2 size={14} /> Merged into {pr.target_name}
                  </span>
                )}
                {pr.status === "rejected" && (
                  <span style={{ fontSize: "12px", color: "#b91c1c", display: "flex", alignItems: "center", gap: "5px", fontWeight: 500 }}>
                    <XCircle size={14} /> Pull request was rejected
                  </span>
                )}
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => {
                    dialogRef.current?.close();
                    onClose();
                  }}
                >
                  Close
                </button>

                {canReview && (
                  <>
                    <button
                      type="button"
                      className="button secondary small"
                      style={{ color: "#b91c1c", borderColor: "#fca5a5" }}
                      onClick={() => setShowRejectConfirm(true)}
                      disabled={submitting}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="button primary small"
                      onClick={handleMerge}
                      disabled={submitting}
                    >
                      {submitting ? (
                        <>
                          <LoaderCircle size={13} className="spin" /> Merging…
                        </>
                      ) : (
                        <>
                          <Check size={13} /> Approve &amp; Merge
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>

      <ConfirmDialog
        isOpen={showRejectConfirm}
        title="Reject Pull Request"
        message={
          <>
            Are you sure you want to reject <strong>#{pr?.id} {pr?.title}</strong>?
          </>
        }
        confirmLabel="Reject PR"
        cancelLabel="Cancel"
        variant="danger"
        loading={submitting}
        onConfirm={executeReject}
        onCancel={() => setShowRejectConfirm(false)}
      />
    </dialog>
  );
}
