"use client";

import { useState, useEffect, useRef } from "react";
import {
  X,
  Shield,
  KeyRound,
  User,
  Search,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Sparkles,
  LoaderCircle,
  RotateCcw,
} from "lucide-react";

interface AdminUserRecord {
  id: string;
  name: string;
  username: string;
  role: string;
  auth_provider?: string;
}

interface AdminUsersModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
}

export function AdminUsersModal({ isOpen, onClose, currentUserId }: AdminUsersModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Reset form states
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) dialog.showModal();
      loadUsers();
      setSelectedUser(null);
      setNewPassword("");
      setError(null);
      setSuccessMessage(null);
      setCopied(false);
    } else {
      if (dialog.open) dialog.close();
    }
  }, [isOpen]);

  async function loadUsers() {
    setLoadingUsers(true);
    try {
      const res = await fetch("/api/users");
      const data = await res.json();
      if (Array.isArray(data)) {
        setUsers(data);
      }
    } catch {
      setError("Failed to load user accounts.");
    } finally {
      setLoadingUsers(false);
    }
  }

  function generateRandomPassword() {
    const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%";
    let pass = "";
    for (let i = 0; i < 12; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(pass);
  }

  function handleStartReset(user: AdminUserRecord) {
    setSelectedUser(user);
    setError(null);
    setSuccessMessage(null);
    setCopied(false);
    generateRandomPassword();
  }

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUser) return;
    if (!newPassword || newPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/users/${selectedUser.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error || "Failed to reset user password.");
        return;
      }

      setSuccessMessage(`Password for @${selectedUser.username} successfully reset!`);
    } catch {
      setError("Network error while resetting password.");
    } finally {
      setSaving(false);
    }
  }

  function copyPassword() {
    if (!newPassword) return;
    navigator.clipboard.writeText(newPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const filteredUsers = users.filter((u) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog admin-users-modal"
      style={{
        maxWidth: "600px",
        width: "100%",
        borderRadius: "14px",
        border: "1px solid var(--border)",
        background: "var(--surface)",
        padding: 0,
        boxShadow: "0 24px 54px rgba(18, 38, 28, 0.24), 0 4px 12px rgba(0, 0, 0, 0.08)",
        overflow: "hidden",
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div style={{ padding: "24px 26px" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "18px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span
              style={{
                display: "grid",
                placeItems: "center",
                width: "36px",
                height: "36px",
                borderRadius: "10px",
                background: "var(--accent-subtle)",
                color: "var(--accent-strong)",
              }}
            >
              <Shield size={19} />
            </span>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <h2 style={{ fontSize: "17px", fontWeight: 700, color: "var(--text)", margin: 0, letterSpacing: "-0.3px" }}>
                  Manage Team & Passwords
                </h2>
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                    background: "#eff6ff",
                    color: "#1d4ed8",
                    padding: "1px 6px",
                    borderRadius: "4px",
                    border: "1px solid #bfdbfe",
                  }}
                >
                  Admin Only
                </span>
              </div>
              <p style={{ fontSize: "12px", color: "var(--muted)", margin: "2px 0 0" }}>
                Reset passwords for member accounts that have lost access.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close dialog"
            style={{ marginTop: "-4px", marginRight: "-6px" }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Search & Stats */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              background: "var(--surface-subtle)",
              border: "1px solid var(--border)",
              borderRadius: "7px",
              padding: "0 10px",
            }}
          >
            <Search size={14} style={{ color: "var(--muted)", marginRight: "8px" }} />
            <input
              type="text"
              placeholder="Search by name, username, or role..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: "100%",
                border: "none",
                outline: "none",
                padding: "8px 0",
                fontSize: "12px",
                background: "transparent",
                color: "var(--text)",
              }}
            />
          </div>
          <span style={{ fontSize: "11px", color: "var(--muted)", whiteSpace: "nowrap" }}>
            {filteredUsers.length} accounts
          </span>
        </div>

        {/* Password Reset Form Area (when a user is selected) */}
        {selectedUser && (
          <div
            style={{
              padding: "16px",
              borderRadius: "10px",
              background: "var(--surface-subtle)",
              border: "1px solid var(--accent)",
              marginBottom: "16px",
              animation: "fadeIn 150ms ease",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <KeyRound size={16} color="var(--accent)" />
                <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--text)" }}>
                  Resetting Password for <strong style={{ color: "var(--accent)" }}>@{selectedUser.username}</strong> ({selectedUser.name})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                style={{
                  background: "none",
                  border: "none",
                  fontSize: "11px",
                  color: "var(--muted)",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            </div>

            {error && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "8px 10px",
                  borderRadius: "6px",
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  color: "#b91c1c",
                  fontSize: "12px",
                  marginBottom: "10px",
                }}
              >
                <AlertCircle size={14} />
                <span>{error}</span>
              </div>
            )}

            {successMessage ? (
              <div
                style={{
                  padding: "12px",
                  borderRadius: "7px",
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  color: "#166534",
                  fontSize: "12px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 600, marginBottom: "6px" }}>
                  <CheckCircle2 size={16} color="#16a34a" /> {successMessage}
                </div>
                <p style={{ margin: "0 0 10px 0", color: "#15803d" }}>
                  Provide this new temporary password to the user:
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <code
                    style={{
                      background: "white",
                      padding: "6px 10px",
                      borderRadius: "5px",
                      border: "1px solid #86efac",
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#14532d",
                      letterSpacing: "0.5px",
                    }}
                  >
                    {newPassword}
                  </code>
                  <button
                    type="button"
                    onClick={copyPassword}
                    className="button secondary small"
                    style={{ padding: "5px 10px", fontSize: "11px", gap: "4px" }}
                  >
                    {copied ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                    <span>{copied ? "Copied" : "Copy Password"}</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetSubmit}>
                <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "10px" }}>
                  <input
                    type="text"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new temporary password"
                    required
                    minLength={6}
                    style={{
                      flex: 1,
                      padding: "8px 12px",
                      fontSize: "13px",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontFamily: "monospace",
                    }}
                  />
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    className="button secondary small"
                    style={{ padding: "8px 10px", fontSize: "12px", gap: "4px", whiteSpace: "nowrap" }}
                    title="Generate secure random password"
                  >
                    <Sparkles size={13} color="var(--accent)" />
                    <span>Generate</span>
                  </button>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={() => setSelectedUser(null)}
                    className="button ghost small"
                    disabled={saving}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="button primary small"
                    disabled={saving}
                    style={{ gap: "5px" }}
                  >
                    {saving ? (
                      <>
                        <LoaderCircle size={13} className="spin" />
                        <span>Resetting…</span>
                      </>
                    ) : (
                      <>
                        <KeyRound size={13} />
                        <span>Confirm Password Reset</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* User list */}
        <div
          style={{
            maxHeight: "340px",
            overflowY: "auto",
            border: "1px solid var(--border)",
            borderRadius: "8px",
          }}
        >
          {loadingUsers ? (
            <div style={{ padding: "30px", textAlign: "center", color: "var(--muted)", fontSize: "12px" }}>
              <LoaderCircle size={18} className="spin" style={{ margin: "0 auto 8px" }} />
              <span>Loading user accounts…</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div style={{ padding: "30px", textAlign: "center", color: "var(--muted)", fontSize: "12px" }}>
              No accounts found matching &quot;{search}&quot;.
            </div>
          ) : (
            filteredUsers.map((u, idx) => {
              const isSelf = u.id === currentUserId;
              const isSso = u.auth_provider === "microsoft";
              const canReset = !isSelf && !isSso;

              return (
                <div
                  key={u.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 14px",
                    borderBottom: idx < filteredUsers.length - 1 ? "1px solid var(--border)" : "none",
                    background: selectedUser?.id === u.id ? "var(--accent-subtle)" : "var(--surface)",
                    transition: "background 100ms ease",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <div
                      style={{
                        width: "30px",
                        height: "30px",
                        borderRadius: "50%",
                        background: u.role === "admin" ? "var(--accent)" : "var(--surface-subtle)",
                        color: u.role === "admin" ? "white" : "var(--text)",
                        display: "grid",
                        placeItems: "center",
                        fontSize: "11px",
                        fontWeight: 700,
                        border: "1px solid var(--border)",
                      }}
                    >
                      {u.name[0]?.toUpperCase() || "U"}
                    </div>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--text)" }}>
                          {u.name}
                        </span>
                        {isSelf && (
                          <span style={{ fontSize: "10px", color: "var(--muted)", fontStyle: "italic" }}>
                            (You)
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: "9px",
                            padding: "1px 5px",
                            borderRadius: "3px",
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: "0.4px",
                            background: u.role === "admin" ? "var(--accent-subtle)" : "var(--surface-subtle)",
                            color: u.role === "admin" ? "var(--accent-strong)" : "var(--muted)",
                            border: "1px solid var(--border)",
                          }}
                        >
                          {u.role}
                        </span>
                        {isSso && (
                          <span style={{ fontSize: "9px", padding: "1px 5px", borderRadius: "3px", background: "#eff6ff", color: "#2563eb", fontWeight: 600 }}>
                            Microsoft SSO
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                        @{u.username}
                      </span>
                    </div>
                  </div>

                  <div>
                    {isSelf ? (
                      <span
                        style={{ fontSize: "11px", color: "var(--muted)", fontStyle: "italic" }}
                        title="Use standard Change Password in user menu"
                      >
                        Use Change Password
                      </span>
                    ) : isSso ? (
                      <span
                        style={{ fontSize: "11px", color: "var(--muted)" }}
                        title="Managed in Azure AD"
                      >
                        SSO Managed
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleStartReset(u)}
                        className="button secondary small"
                        style={{ padding: "4px 10px", fontSize: "11px", gap: "5px" }}
                        title={`Reset password for @${u.username}`}
                      >
                        <KeyRound size={12} color="var(--accent)" />
                        <span>Reset Password</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16px" }}>
          <button type="button" className="button ghost" onClick={onClose} style={{ fontSize: "12px" }}>
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}
