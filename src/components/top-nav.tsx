"use client";

import { useEffect, useState } from "react";
import { ChevronRight, ChevronDown, User, GitPullRequest } from "lucide-react";

interface User {
  id: string;
  name: string;
  username: string;
  role: string;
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
  viewMode = "diagram"
}: {
  currentDocumentName: string;
  onSchemaSelect: (id: string) => void;
  storageWarning: boolean;
  onHomeClick: () => void;
  onPullRequestsClick?: () => void;
  viewMode?: "dashboard" | "diagram";
}) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [schemas, setSchemas] = useState<SchemaData[]>([]);
  const [openPrsCount, setOpenPrsCount] = useState(0);
  
  // Fetch session and list of users/schemas on mount
  useEffect(() => {
    async function loadData() {
      // Fetch session
      const authRes = await fetch("/api/auth");
      const authData = await authRes.json();
      if (authData.user) setCurrentUser(authData.user);

      // Fetch users
      const usersRes = await fetch("/api/users");
      const usersData = await usersRes.json();
      setUsers(usersData);

      // Fetch schemas
      const schemasRes = await fetch("/api/schemas");
      const schemasData = await schemasRes.json();
      setSchemas(schemasData);

      // Fetch PRs count
      try {
        const prsRes = await fetch("/api/prs");
        const prsData = await prsRes.json();
        if (Array.isArray(prsData)) {
          setOpenPrsCount(prsData.filter((p: any) => p.status === "open").length);
        }
      } catch {
        // ignore
      }
    }
    loadData();
  }, []);

  async function login(username: string) {
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username })
    });
    const data = await res.json();
    if (!data.error) {
      setCurrentUser(data);
      // Refresh schemas because we might now have access to private ones
      const schemasRes = await fetch("/api/schemas");
      const schemasData = await schemasRes.json();
      setSchemas(schemasData);
    }
  }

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

      <div className="header-breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--muted)' }}>
        <span style={{ cursor: 'pointer', color: viewMode === 'dashboard' ? 'var(--text)' : 'inherit' }} onClick={onHomeClick}>Dashboard</span>
        {viewMode === "diagram" && (
          <>
            <ChevronRight size={13} />
            <strong style={{ color: 'var(--text)', fontWeight: 500 }}>{currentDocumentName}</strong>
          </>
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
        
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <select 
            value={currentUser?.username || ""}
            onChange={(e) => login(e.target.value)}
            style={{ 
              appearance: 'none',
              background: 'var(--surface-subtle)', 
              border: '1px solid var(--border)', 
              borderRadius: '20px', 
              padding: '4px 28px 4px 10px', 
              fontSize: '12px', 
              color: 'var(--text)',
              cursor: 'pointer',
              fontWeight: 500
            }}
          >
            <option value="" disabled>Switch User</option>
            {users.map(u => (
              <option key={u.id} value={u.username}>{u.name} (@{u.username})</option>
            ))}
          </select>
          <User size={12} style={{ position: 'absolute', right: '10px', pointerEvents: 'none', color: 'var(--muted)' }} />
        </div>
      </div>
    </header>
  );
}
