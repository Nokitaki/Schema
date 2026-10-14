"use client";

import { useEffect, useState, useRef } from "react";
import {
  ChevronRight,
  ChevronDown,
  User as UserIcon,
  GitPullRequest,
  CloudCheck,
  LoaderCircle,
  LogIn,
  LogOut,
  SlidersHorizontal,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  KeyRound,
  ShieldAlert,
  BookOpen,
  Database,
} from "lucide-react";

interface User {
  id: string;
  name: string;
  username: string;
  email?: string;
  role: string;
  auth_provider?: string;
}

interface SchemaData {
  id: string;
  name: string;
  visibility: string;
  is_source_of_truth: number;
}

export function TopNav({
  currentDocumentName,
  onSchemaSelect,
  storageWarning,
  onHomeClick,
  onPullRequestsClick,
  onCatalogClick,
  onDictionaryClick,
  onDiagramClick,
  viewMode = "diagram",
  latestVersion,
  isSavingVersion = false,
  onOpenHistory,
  currentUser: propUser,
  onUserChange,
  onOpenAuth,
  onLogout,
  onOpenSettings,
  onOpenChangePassword,
  onOpenAdminUsers,
}: {
  currentDocumentName: string;
  onSchemaSelect: (id: string) => void;
  storageWarning: boolean;
  onHomeClick: () => void;
  onPullRequestsClick?: () => void;
  onCatalogClick?: () => void;
  onDictionaryClick?: () => void;
  onDiagramClick?: () => void;
  viewMode?: "dashboard" | "diagram" | "dictionary" | "catalog";
  latestVersion?: { number: number; name: string | null } | null;
  isSavingVersion?: boolean;
  onOpenHistory?: () => void;
  currentUser?: User | null;
  onUserChange?: (user: User | null) => void;
  onOpenAuth?: () => void;
  onLogout?: () => void;
  onOpenSettings?: () => void;
  onOpenChangePassword?: () => void;
  onOpenAdminUsers?: () => void;
}) {
  const [currentUser, setCurrentUser] = useState<User | null>(propUser || null);
  const [users, setUsers] = useState<User[]>([]);
  const [schemas, setSchemas] = useState<SchemaData[]>([]);
  const [openPrsCount, setOpenPrsCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCurrentUser(propUser || null);
  }, [propUser]);

  // Close user dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [menuOpen]);

  // Fetch session and list of users/schemas on mount
  useEffect(() => {
    async function loadData() {
      try {
        const authRes = await fetch("/api/auth");
        const authData = await authRes.json();
        if (authData.user) {
          setCurrentUser(authData.user);
          onUserChange?.(authData.user);

          try {
            const usersRes = await fetch("/api/users");
            const usersData = await usersRes.json();
            if (Array.isArray(usersData)) setUsers(usersData);
          } catch {}

          try {
            const schemasRes = await fetch("/api/schemas");
            const schemasData = await schemasRes.json();
            if (Array.isArray(schemasData)) setSchemas(schemasData);
          } catch {}

          try {
            const prsRes = await fetch("/api/prs");
            const prsData = await prsRes.json();
            if (Array.isArray(prsData)) {
              setOpenPrsCount(prsData.filter((p: any) => p.status === "open").length);
            }
          } catch {}
        } else {
          setCurrentUser(null);
          onUserChange?.(null);
          setUsers([]);
          setSchemas([]);
          setOpenPrsCount(0);
        }
      } catch {}
    }
    loadData();
  }, []);

  async function handleLogout() {
    setMenuOpen(false);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}

    setCurrentUser(null);
    onUserChange?.(null);
    onLogout?.();

    try {
      const channel = new BroadcastChannel("schema_user_channel");
      channel.postMessage({ type: "USER_LOGGED_OUT" });
      channel.close();
    } catch {}

    // Refresh schemas list to drop private schemas user no longer has access to
    try {
      const schemasRes = await fetch("/api/schemas");
      const schemasData = await schemasRes.json();
      if (Array.isArray(schemasData)) setSchemas(schemasData);
    } catch {}
  }

  // Generate user avatar initial
  const userInitial = (currentUser?.name || currentUser?.username || "U")[0].toUpperCase();

  return (
    <header className="app-header" style={{ display: 'flex', justifyContent: 'space-between', padding: '0 16px', height: '48px', alignItems: 'center', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
      <button onClick={onHomeClick} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
        <span className="brand-mark">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" width="16" height="16">
            <rect x="2.5" y="2" width="7" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
            <rect x="14.5" y="14" width="7" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M6 10v8h8.5M9.5 6H18v8" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </span>
        <span style={{ color: 'var(--text)' }}>schema<span className="brand-period" style={{ color: 'var(--accent)' }}>.</span></span>
        <span className="beta-badge" style={{ fontSize: '9px', padding: '2px 4px', background: 'var(--accent-subtle)', borderRadius: '4px', color: 'var(--accent-strong)' }}>LOCAL</span>
      </button>

      <div className="header-breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
        <button
          type="button"
          onClick={onHomeClick}
          style={{
            background: viewMode === "dashboard" ? "var(--surface-subtle)" : "transparent",
            border: viewMode === "dashboard" ? "1px solid var(--border)" : "1px solid transparent",
            borderRadius: "6px",
            padding: "4px 8px",
            color: viewMode === "dashboard" ? "var(--text)" : "var(--muted)",
            cursor: "pointer",
            fontWeight: viewMode === "dashboard" ? 600 : 500,
            fontSize: "12px",
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
          }}
        >
          Dashboard
        </button>

        {onDiagramClick && (
          <button
            type="button"
            onClick={onDiagramClick}
            style={{
              background: viewMode === "diagram" ? "var(--surface-subtle)" : "transparent",
              border: viewMode === "diagram" ? "1px solid var(--border)" : "1px solid transparent",
              borderRadius: "6px",
              padding: "4px 8px",
              color: viewMode === "diagram" ? "var(--text)" : "var(--muted)",
              cursor: "pointer",
              fontWeight: viewMode === "diagram" ? 600 : 500,
              fontSize: "12px",
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            Diagram
            {currentDocumentName && (
              <span style={{ opacity: 0.7, maxWidth: "120px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                ({currentDocumentName})
              </span>
            )}
          </button>
        )}

        {onDictionaryClick && (
          <button
            type="button"
            onClick={onDictionaryClick}
            style={{
              background: viewMode === "dictionary" ? "var(--surface-subtle)" : "transparent",
              border: viewMode === "dictionary" ? "1px solid var(--border)" : "1px solid transparent",
              borderRadius: "6px",
              padding: "4px 8px",
              color: viewMode === "dictionary" ? "var(--text)" : "var(--muted)",
              cursor: "pointer",
              fontWeight: viewMode === "dictionary" ? 600 : 500,
              fontSize: "12px",
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            <Database size={13} color={viewMode === "dictionary" ? "var(--accent)" : "currentColor"} />
            Dictionary
          </button>
        )}

        {onCatalogClick && (
          <button
            type="button"
            onClick={onCatalogClick}
            style={{
              background: viewMode === "catalog" ? "var(--surface-subtle)" : "transparent",
              border: viewMode === "catalog" ? "1px solid var(--border)" : "1px solid transparent",
              borderRadius: "6px",
              padding: "4px 8px",
              color: viewMode === "catalog" ? "var(--text)" : "var(--muted)",
              cursor: "pointer",
              fontWeight: viewMode === "catalog" ? 600 : 500,
              fontSize: "12px",
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            <BookOpen size={13} color={viewMode === "catalog" ? "var(--accent)" : "currentColor"} />
            Catalog
          </button>
        )}

        {viewMode === "diagram" && onOpenHistory && (
          <button
            type="button"
            className={`breadcrumb-cloud-pill ${isSavingVersion ? "saving" : "saved"}`}
            onClick={onOpenHistory}
            title="Click to view Version History & backups"
            style={{ marginLeft: 4 }}
          >
            {isSavingVersion ? (
              <>
                <LoaderCircle size={12} className="spin text-accent" />
                <span>Saving…</span>
              </>
            ) : (
              <>
                <CloudCheck size={13} className="cloud-saved-icon" />
                <span>
                  {latestVersion
                    ? `Saved · v${latestVersion.number}${latestVersion.name ? ` (${latestVersion.name})` : ""}`
                    : "Saved to Cloud"}
                </span>
              </>
            )}
          </button>
        )}
      </div>

      <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {onPullRequestsClick && (
          <button
            onClick={onPullRequestsClick}
            style={{
              background: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
              borderRadius: '6px',
              padding: '4px 10px',
              fontSize: '12px',
              color: 'var(--text)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontWeight: 500,
              transition: 'all 120ms ease'
            }}
            title="View Pull Requests"
          >
            <GitPullRequest size={13} color="var(--accent)" />
            <span>Pull Requests</span>
            {openPrsCount > 0 && (
              <span style={{ fontSize: '10px', background: '#e0f2fe', color: '#0369a1', padding: '1px 6px', borderRadius: '10px', fontWeight: 600 }}>
                {openPrsCount}
              </span>
            )}
          </button>
        )}

        <span className="local-status" style={{ fontSize: '11px', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span className="status-dot" style={{ width: '6px', height: '6px', borderRadius: '50%', background: storageWarning ? '#ff4d4d' : '#4ade80' }} />
          {storageWarning ? "Storage unavailable" : "Saved locally"}
        </span>

        {/* User Account / Sign In area */}
        {currentUser ? (
          <div ref={menuRef} style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                background: "var(--surface-subtle)",
                border: "1px solid var(--border)",
                borderRadius: "20px",
                padding: "3px 10px 3px 4px",
                cursor: "pointer",
                transition: "all 140ms ease",
              }}
              aria-label="User account menu"
            >
              <span
                style={{
                  width: "24px",
                  height: "24px",
                  borderRadius: "50%",
                  background: currentUser.role === "admin" ? "var(--accent)" : "#3b82f6",
                  color: "white",
                  fontSize: "11px",
                  fontWeight: 700,
                  display: "grid",
                  placeItems: "center",
                }}
              >
                {userInitial}
              </span>
              <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text)", maxWidth: "120px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {currentUser.name}
              </span>
              <span
                style={{
                  fontSize: "9px",
                  padding: "1px 5px",
                  borderRadius: "10px",
                  fontWeight: 600,
                  textTransform: "uppercase",
                  background: currentUser.role === "admin" ? "var(--accent-subtle)" : "#eff6ff",
                  color: currentUser.role === "admin" ? "var(--accent-strong)" : "#1d4ed8",
                }}
              >
                {currentUser.role}
              </span>
              <ChevronDown size={12} color="var(--muted)" />
            </button>

            {/* Dropdown Profile Menu */}
            {menuOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 6px)",
                  right: 0,
                  width: "240px",
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  boxShadow: "0 10px 28px rgba(0,0,0,0.12), 0 2px 6px rgba(0,0,0,0.04)",
                  padding: "6px",
                  zIndex: 100,
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                }}
              >
                {/* Profile Header */}
                <div style={{ padding: "10px 10px 8px", borderBottom: "1px solid var(--border)", marginBottom: "4px" }}>
                  <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text)" }}>{currentUser.name}</div>
                  <div style={{ fontSize: "11px", color: "var(--muted)" }}>@{currentUser.username}</div>
                  {currentUser.email && (
                    <div style={{ fontSize: "11px", color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {currentUser.email}
                    </div>
                  )}
                  {currentUser.auth_provider === "microsoft" && (
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "4px", marginTop: "6px", fontSize: "10px", color: "#2563eb", background: "#eff6ff", padding: "1px 6px", borderRadius: "4px" }}>
                      <Sparkles size={11} /> Microsoft SSO
                    </div>
                  )}
                </div>

                {/* Change Password (for local accounts) */}
                {onOpenChangePassword && currentUser.auth_provider !== "microsoft" && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onOpenChangePassword(); }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      width: "100%",
                      padding: "8px 10px",
                      border: "none",
                      background: "transparent",
                      borderRadius: "6px",
                      fontSize: "12px",
                      color: "var(--text)",
                      textAlign: "left",
                      cursor: "pointer",
                      transition: "background 120ms ease",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "var(--surface-subtle)")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <KeyRound size={14} color="var(--muted)" />
                    <span>Change My Password</span>
                  </button>
                )}

                {/* Admin: Reset Member Passwords */}
                {currentUser.role === "admin" && onOpenAdminUsers && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onOpenAdminUsers(); }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      width: "100%",
                      padding: "8px 10px",
                      border: "none",
                      background: "transparent",
                      borderRadius: "6px",
                      fontSize: "12px",
                      color: "var(--accent-strong)",
                      textAlign: "left",
                      cursor: "pointer",
                      transition: "background 120ms ease",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "var(--accent-subtle)")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <ShieldAlert size={14} color="var(--accent)" />
                    <span>Reset Member Passwords</span>
                  </button>
                )}

                {/* Switch Account */}
                {onOpenAuth && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onOpenAuth(); }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      width: "100%",
                      padding: "8px 10px",
                      border: "none",
                      background: "transparent",
                      borderRadius: "6px",
                      fontSize: "12px",
                      color: "var(--text)",
                      textAlign: "left",
                      cursor: "pointer",
                      transition: "background 120ms ease",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "var(--surface-subtle)")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <RefreshCw size={14} color="var(--muted)" />
                    <span>Switch Account</span>
                  </button>
                )}

                {/* Settings Dialog */}
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onOpenSettings(); }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      width: "100%",
                      padding: "8px 10px",
                      border: "none",
                      background: "transparent",
                      borderRadius: "6px",
                      fontSize: "12px",
                      color: "var(--text)",
                      textAlign: "left",
                      cursor: "pointer",
                      transition: "background 120ms ease",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "var(--surface-subtle)")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <SlidersHorizontal size={14} color="var(--muted)" />
                    <span>Diagram Preferences</span>
                  </button>
                )}

                <div style={{ height: "1px", background: "var(--border)", margin: "4px 0" }} />

                {/* Sign Out */}
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    width: "100%",
                    padding: "8px 10px",
                    border: "none",
                    background: "transparent",
                    borderRadius: "6px",
                    fontSize: "12px",
                    color: "#dc2626",
                    textAlign: "left",
                    cursor: "pointer",
                    transition: "background 120ms ease",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "#fef2f2")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <LogOut size={14} color="#dc2626" />
                  <span style={{ fontWeight: 500 }}>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Sign In button for Guest / Logged Out state */
          <button
            type="button"
            onClick={onOpenAuth}
            className="button primary small"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 12px",
              borderRadius: "20px",
              fontSize: "12px",
              fontWeight: 600,
            }}
          >
            <LogIn size={13} />
            <span>Sign In</span>
          </button>
        )}
      </div>
    </header>
  );
}
