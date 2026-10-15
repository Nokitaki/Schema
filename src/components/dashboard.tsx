"use client";

import { useEffect, useRef, useState } from "react";
import { 
  LayoutGrid, 
  FileText, 
  Lock, 
  Globe, 
  ArrowRight, 
  GitFork, 
  Trash2, 
  AlertTriangle, 
  Pencil, 
  GitPullRequest,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  Plus,
  LoaderCircle
} from "lucide-react";
import { ReviewPRDialog } from "./review-pr-dialog";
import { ConfirmDialog } from "./confirm-dialog";

interface SchemaData {
  id: string;
  name: string;
  description: string;
  visibility: string;
  is_source_of_truth: number;
  forked_from_id?: string | null;
  owner_id: string;
  created_at: string;
}

interface PRSummary {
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
  target_name: string;
}

export function Dashboard({
  schemas,
  onSelectSchema,
  onSchemaForked,
  currentUser,
  initialTab = "schemas",
  onTabChange,
  onRequireAuth,
}: {
  schemas: SchemaData[];
  onSelectSchema: (id: string) => void;
  onSchemaForked?: () => void;
  currentUser?: any;
  initialTab?: "schemas" | "prs";
  onTabChange?: (tab: "schemas" | "prs") => void;
  onRequireAuth?: (prompt?: string) => void;
}) {
  const [tab, setTab] = useState<"schemas" | "prs">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("schema:dashboardTab") as "schemas" | "prs";
      if (saved === "schemas" || saved === "prs") return saved;
    }
    return initialTab;
  });

  const prevInitialTab = useRef(initialTab);
  useEffect(() => {
    if (prevInitialTab.current !== initialTab) {
      prevInitialTab.current = initialTab;
      setTab(initialTab);
      try {
        localStorage.setItem("schema:dashboardTab", initialTab);
      } catch {}
    }
  }, [initialTab]);

  const handleTabChange = (newTab: "schemas" | "prs") => {
    setTab(newTab);
    onTabChange?.(newTab);
    try {
      localStorage.setItem("schema:dashboardTab", newTab);
      if (newTab === "prs") {
        const saved = localStorage.getItem("schema:prFilter") as any;
        if (["all", "open", "approved", "rejected"].includes(saved)) {
          setPrFilter(saved);
        }
      }
    } catch {}
  };

  const [schemaToFork, setSchemaToFork] = useState<SchemaData | null>(null);
  const [isForking, setIsForking] = useState(false);
  const [schemaToDelete, setSchemaToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [schemaToRename, setSchemaToRename] = useState<SchemaData | null>(null);
  const [renameInput, setRenameInput] = useState("");

  const [prs, setPrs] = useState<PRSummary[]>([]);
  const [loadingPrs, setLoadingPrs] = useState(false);
  const [prFilter, setPrFilter] = useState<"all" | "open" | "approved" | "rejected">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("schema:prFilter") as any;
      if (["all", "open", "approved", "rejected"].includes(saved)) return saved;
    }
    return "all";
  });

  const handleFilterChange = (filter: "all" | "open" | "approved" | "rejected") => {
    setPrFilter(filter);
    try {
      localStorage.setItem("schema:prFilter", filter);
    } catch {}
  };

  const [activePrId, setActivePrId] = useState<string | null>(null);
  const reviewPrDialogRef = useRef<HTMLDialogElement>(null);

  const canonical = schemas.filter(s => s.is_source_of_truth === 1);
  const userForks = schemas.filter(s => s.is_source_of_truth === 0);

  async function fetchPrs() {
    try {
      const res = await fetch("/api/prs");
      const data = await res.json();
      if (Array.isArray(data)) {
        setPrs(data);
      }
    } catch {
      // ignore
    } finally {
      setLoadingPrs(false);
    }
  }

  useEffect(() => {
    setLoadingPrs(prs.length === 0);
    fetchPrs();

    // Listen to real-time events across windows/modals for instantaneous sync
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("schema_user_channel");
      channel.onmessage = (event) => {
        if (event.data?.type === "PR_CREATED") {
          if (event.data?.isSyncUpstream || event.data?.status === "approved") {
            setPrFilter("approved");
            try {
              localStorage.setItem("schema:prFilter", "approved");
            } catch {}
          }
          fetchPrs();
        } else if (event.data?.type === "PR_UPDATED") {
          const { prId, status } = event.data;
          if (prId && status) {
            setPrs((prev) => prev.map((p) => (p.id === prId ? { ...p, status } : p)));
          }
          fetchPrs();
        }
      };
    } catch {}
    return () => {
      channel?.close();
    };
  }, []);

  function handleInitiateFork(e: React.MouseEvent, schema: SchemaData) {
    e.stopPropagation();
    if (!currentUser) {
      if (onRequireAuth) {
        onRequireAuth("Please sign in to fork schemas into your personal workspace.");
      } else {
        alert("Please sign in to fork schemas.");
      }
      return;
    }
    const existingFork = userForks.find((f) => f.forked_from_id === schema.id);
    if (existingFork) {
      onSelectSchema(existingFork.id);
      return;
    }
    setSchemaToFork(schema);
  }


  async function executeFork() {
    if (!schemaToFork) return;
    setIsForking(true);
    try {
      const res = await fetch("/api/schemas/fork", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceSchemaId: schemaToFork.id })
      });
      const data = await res.json();
      if (!data.error) {
        const forkedId = data.id;
        setSchemaToFork(null);
        if (onSchemaForked) onSchemaForked();
        onSelectSchema(forkedId);
      } else {
        alert(data.error);
      }
    } catch {
      alert("Failed to fork schema");
    } finally {
      setIsForking(false);
    }
  }

  async function confirmDelete() {
    if (!schemaToDelete) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/schemas/${schemaToDelete}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setSchemaToDelete(null);
        if (onSchemaForked) onSchemaForked();
      } else {
        alert(data.error || "Failed to delete schema");
      }
    } catch {
      alert("Failed to delete schema");
    } finally {
      setIsDeleting(false);
    }
  }

  async function confirmRename(e: React.FormEvent) {
    e.preventDefault();
    if (!schemaToRename || !renameInput.trim()) return;

    const res = await fetch(`/api/schemas/${schemaToRename.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: renameInput.trim() })
    });
    const data = await res.json();
    if (data.success) {
      setSchemaToRename(null);
      if (onSchemaForked) onSchemaForked();
    } else {
      alert(data.error || "Failed to rename schema");
    }
  }

  const openPrsCount = prs.filter(p => p.status === "open").length;

  const filteredPrs = prs.filter(pr => {
    if (prFilter === "all") return true;
    return pr.status === prFilter;
  });

  return (
    <div className="dashboard-container" style={{ padding: '40px', maxWidth: '1000px', margin: '0 auto', width: '100%', position: 'relative' }}>
      <header style={{ marginBottom: '28px' }}>
        <h1 style={{ fontSize: '24px', fontWeight: 600, color: 'var(--text)' }}>
          {tab === "schemas" ? "Schema Catalog" : "Pull Requests"}
        </h1>
        <p style={{ color: 'var(--muted)', marginTop: '8px', fontSize: '14px' }}>
          {tab === "schemas" 
            ? "Browse, fork, and manage your database schemas." 
            : "Review proposed changes, inspect granular diffs, and merge into canonical schemas."}
        </p>
      </header>

      {/* Tabs Switcher */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', marginBottom: '32px' }}>
        <button
          onClick={() => handleTabChange("schemas")}
          style={{
            background: 'none',
            border: 'none',
            borderBottom: tab === "schemas" ? '2px solid var(--accent)' : '2px solid transparent',
            padding: '10px 16px',
            fontSize: '14px',
            fontWeight: tab === "schemas" ? 600 : 500,
            color: tab === "schemas" ? 'var(--accent)' : 'var(--muted)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'color 120ms ease'
          }}
        >
          <LayoutGrid size={15} /> Schemas
          <span style={{ fontSize: '11px', background: 'var(--surface-subtle)', padding: '2px 7px', borderRadius: '10px', color: 'var(--muted)' }}>
            {schemas.length}
          </span>
        </button>

        <button
          onClick={() => handleTabChange("prs")}
          style={{
            background: 'none',
            border: 'none',
            borderBottom: tab === "prs" ? '2px solid var(--accent)' : '2px solid transparent',
            padding: '10px 16px',
            fontSize: '14px',
            fontWeight: tab === "prs" ? 600 : 500,
            color: tab === "prs" ? 'var(--accent)' : 'var(--muted)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'color 120ms ease'
          }}
        >
          <GitPullRequest size={15} /> Pull Requests
          <span
            style={{
              fontSize: '11px',
              background: openPrsCount > 0 ? '#e0f2fe' : 'var(--surface-subtle)',
              color: openPrsCount > 0 ? '#0369a1' : 'var(--muted)',
              padding: '2px 7px',
              borderRadius: '10px',
              fontWeight: 600
            }}
          >
            {openPrsCount}
          </span>
        </button>
      </div>

      {tab === "schemas" ? (
        <>
          <section style={{ marginBottom: '40px' }}>
            <h2 style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <LayoutGrid size={14} /> Canonical Schemas
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
              {canonical.map(schema => (
                <div 
                  key={schema.id} 
                  onClick={() => onSelectSchema(schema.id)}
                  style={{ 
                    border: '1px solid var(--border)', 
                    borderRadius: '8px', 
                    padding: '20px', 
                    background: 'var(--surface-subtle)', 
                    cursor: 'pointer',
                    transition: 'border-color 0.2s',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <FileText size={14} color="var(--accent)" /> {schema.name}
                      </h3>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSchemaToRename(schema);
                          setRenameInput(schema.name);
                        }}
                        style={{ background: 'none', border: 'none', padding: '3px', color: 'var(--muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', borderRadius: '4px' }}
                        title="Rename schema"
                      >
                        <Pencil size={12} />
                      </button>
                    </div>
                    <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--accent-strong)', background: '#ffffff', border: '1px solid var(--border)', padding: '2px 6px', borderRadius: '4px' }}>
                      SOURCE OF TRUTH
                    </span>
                  </div>
                  <p style={{ fontSize: '13px', color: 'var(--muted)', lineHeight: 1.5, flex: 1 }}>{schema.description}</p>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '8px', borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      {(() => {
                        const existingFork = userForks.find((f) => f.forked_from_id === schema.id);
                        if (existingFork) {
                          return (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectSchema(existingFork.id);
                              }}
                              style={{
                                background: 'var(--surface)',
                                color: 'var(--text)',
                                border: '1px solid var(--border)',
                                borderRadius: '4px',
                                padding: '4px 8px',
                                fontSize: '11px',
                                fontWeight: 500,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                              title={`You already forked this schema. Click to open ${existingFork.name}`}
                            >
                              <GitFork size={12} color="var(--accent)" /> Forked
                            </button>
                          );
                        }
                        return (
                          <button
                            onClick={(e) => handleInitiateFork(e, schema)}
                            style={{
                              background: 'var(--accent)',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              padding: '4px 8px',
                              fontSize: '11px',
                              fontWeight: 500,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <GitFork size={12} /> Fork
                          </button>
                        );
                      })()}
                      <span style={{ fontSize: '11px', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Globe size={12} /> {schema.visibility}
                      </span>
                    </div>

                    <span style={{ fontSize: '11px', color: 'var(--accent)', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '4px' }}>
                      Open workspace <ArrowRight size={12} />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {userForks.length > 0 && (
            <section>
              <h2 style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <GitFork size={14} /> My Forks
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
                {userForks.map(schema => (
                  <div 
                    key={schema.id} 
                    onClick={() => onSelectSchema(schema.id)}
                    style={{ 
                      border: '1px solid var(--border)', 
                      borderRadius: '8px', 
                      padding: '20px', 
                      background: 'var(--surface)', 
                      cursor: 'pointer',
                      transition: 'border-color 0.2s',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <GitFork size={14} color="var(--muted)" /> {schema.name}
                      </h3>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSchemaToRename(schema);
                          setRenameInput(schema.name);
                        }}
                        style={{ background: 'none', border: 'none', padding: '3px', color: 'var(--muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', borderRadius: '4px' }}
                        title="Rename schema"
                      >
                        <Pencil size={12} />
                      </button>
                    </div>
                    <p style={{ fontSize: '13px', color: 'var(--muted)', lineHeight: 1.5, flex: 1 }}>{schema.description || "No description provided."}</p>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '8px', borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
                      <div style={{ display: 'flex', gap: '12px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {schema.visibility === 'private' ? <Lock size={12} /> : <Globe size={12} />} {schema.visibility}
                        </span>
                        <button 
                          onClick={(e) => { e.stopPropagation(); setSchemaToDelete(schema.id); }} 
                          style={{ background: 'none', border: 'none', padding: 0, color: 'var(--muted)', cursor: 'pointer', display: 'flex', alignItems: 'center' }} 
                          title="Delete fork"
                        >
                          <Trash2 size={13} style={{ opacity: 0.7 }} onMouseEnter={(e) => e.currentTarget.style.color = '#ff4d4d'} onMouseLeave={(e) => e.currentTarget.style.color = 'inherit'} />
                        </button>
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--accent)', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '4px' }}>
                        Continue editing <ArrowRight size={12} />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        /* Pull Requests Tab */
        <section>
          {/* Filters Bar & New PR Action */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                onClick={() => handleFilterChange("all")}
                style={{
                  border: '1px solid var(--border)',
                  background: prFilter === "all" ? 'var(--accent)' : 'var(--surface)',
                  color: prFilter === "all" ? 'white' : 'var(--text)',
                  padding: '6px 14px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 120ms ease'
                }}
              >
                All ({prs.length})
              </button>
              <button
                onClick={() => handleFilterChange("open")}
                style={{
                  border: '1px solid var(--border)',
                  background: prFilter === "open" ? 'var(--accent)' : 'var(--surface)',
                  color: prFilter === "open" ? 'white' : 'var(--text)',
                  padding: '6px 14px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 120ms ease'
                }}
              >
                Open ({prs.filter(p => p.status === "open").length})
              </button>
              <button
                onClick={() => handleFilterChange("approved")}
                style={{
                  border: '1px solid var(--border)',
                  background: prFilter === "approved" ? 'var(--accent)' : 'var(--surface)',
                  color: prFilter === "approved" ? 'white' : 'var(--text)',
                  padding: '6px 14px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 120ms ease'
                }}
              >
                Merged ({prs.filter(p => p.status === "approved").length})
              </button>
              <button
                onClick={() => handleFilterChange("rejected")}
                style={{
                  border: '1px solid var(--border)',
                  background: prFilter === "rejected" ? 'var(--accent)' : 'var(--surface)',
                  color: prFilter === "rejected" ? 'white' : 'var(--text)',
                  padding: '6px 14px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 120ms ease'
                }}
              >
                Rejected ({prs.filter(p => p.status === "rejected").length})
              </button>
            </div>
          </div>

          {loadingPrs && prs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
              <LoaderCircle size={24} className="spin" style={{ color: 'var(--accent)' }} />
              <p style={{ fontSize: '13px', margin: 0 }}>Loading pull requests…</p>
            </div>
          ) : filteredPrs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', border: '1px dashed var(--border)', borderRadius: '12px', background: 'var(--surface-subtle)' }}>
              <GitPullRequest size={36} color="var(--muted)" style={{ margin: '0 auto 12px', opacity: 0.7 }} />
              <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text)', margin: '0 0 6px' }}>
                {prFilter === "all" ? "No Pull Requests Yet" : `No ${prFilter} Pull Requests`}
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--muted)', margin: 0, maxWidth: '420px', marginInline: 'auto' }}>
                When authors submit changes from their forks, they will appear here for approvers to review and merge into canonical schemas.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {filteredPrs.map(pr => {
                const isAdmin = currentUser?.role === "admin";
                const isApprover = pr.approver_id === currentUser?.id;
                const canReview = pr.status === "open" && (isApprover || isAdmin);

                return (
                  <div
                    key={pr.id}
                    onClick={() => {
                      setActivePrId(pr.id);
                      reviewPrDialogRef.current?.showModal();
                    }}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      padding: '16px 20px',
                      background: 'var(--surface)',
                      cursor: 'pointer',
                      transition: 'border-color 150ms ease, box-shadow 150ms ease',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = 'var(--accent)';
                      e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'var(--border)';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ color: pr.status === "open" ? "#0284c7" : pr.status === "approved" ? "#16a34a" : "#dc2626" }}>
                          {pr.status === "open" ? <GitPullRequest size={16} /> : pr.status === "approved" ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                        </div>
                        <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text)', margin: 0 }}>
                          {pr.title}
                        </h3>
                        <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--muted)' }}>
                          #{pr.id.slice(-6)}
                        </span>
                      </div>

                      <div>
                        {pr.status === "open" && (
                          <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600 }}>
                            OPEN
                          </span>
                        )}
                        {pr.status === "approved" && (
                          <span style={{ background: '#dcfce7', color: '#15803d', padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600 }}>
                            MERGED
                          </span>
                        )}
                        {pr.status === "rejected" && (
                          <span style={{ background: '#fee2e2', color: '#b91c1c', padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600 }}>
                            REJECTED
                          </span>
                        )}
                      </div>
                    </div>

                    {pr.description && (
                      <p style={{ fontSize: '13px', color: 'var(--muted)', margin: 0, lineHeight: 1.4 }}>
                        {pr.description}
                      </p>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px', borderTop: '1px solid #f2f5f1', paddingTop: '10px', fontSize: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--surface-subtle)', border: '1px solid var(--border)', padding: '2px 8px', borderRadius: '4px' }}>
                          <span style={{ fontWeight: 500, color: 'var(--text)' }}>{pr.source_name}</span>
                          <ArrowRight size={11} color="var(--muted)" />
                          <span style={{ fontWeight: 600, color: 'var(--accent)' }}>{pr.target_name}</span>
                        </div>

                        <span style={{ color: 'var(--muted)' }}>
                          Author: <strong>@{pr.creator_username}</strong>
                        </span>
                        {pr.approver_username && (
                          <span style={{ color: 'var(--muted)' }}>
                            Approver: <strong>@{pr.approver_username}</strong>
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          className={`button ${canReview ? "primary" : "secondary"} small`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActivePrId(pr.id);
                            reviewPrDialogRef.current?.showModal();
                          }}
                        >
                          {canReview ? "Review & Merge" : "View Details"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Rename Schema Modal */}
      {schemaToRename && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(2px)' }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '24px', width: '100%', maxWidth: '420px', boxShadow: '0 8px 32px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px', color: 'var(--accent)' }}>
              <div style={{ background: 'var(--accent-subtle)', padding: '8px', borderRadius: '50%' }}>
                <Pencil size={20} />
              </div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text)', margin: 0 }}>Rename Schema</h2>
            </div>
            <form onSubmit={confirmRename}>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text)', marginBottom: '6px' }}>Schema Name</label>
                <input
                  autoFocus
                  required
                  value={renameInput}
                  onChange={(e) => setRenameInput(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '14px', background: '#ffffff', color: 'var(--text)', outline: 'none' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" onClick={() => setSchemaToRename(null)} style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', color: 'var(--text)', padding: '8px 16px', borderRadius: '6px', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}>
                  Cancel
                </button>
                <button type="submit" style={{ background: 'var(--accent)', border: 'none', color: 'white', padding: '8px 16px', borderRadius: '6px', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}>
                  Save Name
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Fork Confirmation Dialog */}
      <ConfirmDialog
        isOpen={!!schemaToDelete}
        title="Delete Fork"
        message="Are you sure you want to delete this fork? This action is permanent and cannot be undone."
        confirmLabel="Yes, delete fork"
        cancelLabel="Cancel"
        variant="danger"
        icon={<Trash2 size={18} />}
        loading={isDeleting}
        onConfirm={confirmDelete}
        onCancel={() => setSchemaToDelete(null)}
      />

      {/* Fork Confirmation Dialog */}
      <ConfirmDialog
        isOpen={!!schemaToFork}
        title="Fork Schema"
        message={
          <>
            Create a personal working fork of <strong>{schemaToFork?.name}</strong> as <strong>{schemaToFork?.name} ({currentUser?.name || currentUser?.username || "You"})</strong>?
          </>
        }
        confirmLabel="Fork Schema"
        cancelLabel="Cancel"
        variant="primary"
        icon={<GitFork size={18} />}
        loading={isForking}
        onConfirm={executeFork}
        onCancel={() => {
          if (!isForking) setSchemaToFork(null);
        }}
      />

      {/* Review & Merge PR Dialog */}
      <ReviewPRDialog
        dialogRef={reviewPrDialogRef}
        prId={activePrId}
        currentUser={currentUser}
        onClose={() => setActivePrId(null)}
        onMerged={(outcome, targetPrId) => {
          const prIdToUpdate = targetPrId || activePrId;
          // Retain view on Pull Requests tab
          setTab("prs");
          onTabChange?.("prs");
          try {
            localStorage.setItem("schema:dashboardTab", "prs");
          } catch {}

          // Switch filter to match outcome
          if (outcome === "rejected") {
            setPrFilter("rejected");
            try {
              localStorage.setItem("schema:prFilter", "rejected");
            } catch {}
          } else if (outcome === "approved") {
            setPrFilter("approved");
            try {
              localStorage.setItem("schema:prFilter", "approved");
            } catch {}
          }

          // Optimistically update memory state instantly (0ms delay!)
          if (prIdToUpdate && outcome) {
            setPrs((prev) =>
              prev.map((p) => (p.id === prIdToUpdate ? { ...p, status: outcome } : p))
            );
          }

          fetchPrs();
          if (outcome === "approved" && onSchemaForked) {
            onSchemaForked();
          }
        }}
      />
    </div>
  );
}
