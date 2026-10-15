"use client";

import { useState, useEffect, useRef } from "react";
import {
  X,
  Shield,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  User,
  Search,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Sparkles,
  LoaderCircle,
  UserPlus,
  Trash2,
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
  currentUserId?: string;
  currentUser?: { id: string; name: string; username: string; role?: string; auth_provider?: string } | null;
}

export function AdminUsersModal({ isOpen, onClose, currentUserId, currentUser }: AdminUsersModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Reset password states
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Add User states
  const [showAddUser, setShowAddUser] = useState(false);
  const [addName, setAddName] = useState("");
  const [addUsername, setAddUsername] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [addRole, setAddRole] = useState<"member" | "admin">("member");
  const [addingUser, setAddingUser] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [createdUserCredentials, setCreatedUserCredentials] = useState<{
    name: string;
    username: string;
    password: string;
  } | null>(null);

  // Single Delete User states
  const [deletingUser, setDeletingUser] = useState<AdminUserRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Multi-select / Bulk Delete states
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null);

  // Role Elevation states
  const [roleUser, setRoleUser] = useState<AdminUserRecord | null>(null);
  const [targetRole, setTargetRole] = useState<"member" | "admin">("admin");
  const [savingRole, setSavingRole] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [roleSuccess, setRoleSuccess] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) dialog.showModal();
      loadUsers();
      setSelectedUser(null);
      setDeletingUser(null);
      setShowAddUser(false);
      setShowBulkDeleteConfirm(false);
      setRoleUser(null);
      setSelectedIds(new Set());
      setNewPassword("");
      setError(null);
      setSuccessMessage(null);
      setCopied(false);
      setAddError(null);
      setDeleteError(null);
      setBulkDeleteError(null);
      setRoleError(null);
      setRoleSuccess(null);
      setCreatedUserCredentials(null);
    } else {
      if (dialog.open) dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("schema_user_channel");
      channel.onmessage = (event) => {
        if (event.data?.type === "USER_CHANGED" && event.data?.user) {
          const updated = event.data.user;
          setUsers((prev) =>
            prev.map((u) =>
              u.id === updated.id
                ? { ...u, name: updated.name, username: updated.username }
                : u
            )
          );
        }
      };
    } catch {}
    return () => {
      try {
        channel?.close();
      } catch {}
    };
  }, []);

  useEffect(() => {
    if (currentUser) {
      setUsers((prev) =>
        prev.map((u) =>
          u.id === currentUser.id
            ? { ...u, name: currentUser.name, username: currentUser.username }
            : u
        )
      );
    }
  }, [currentUser?.id, currentUser?.name, currentUser?.username]);

  async function loadUsers() {
    setLoadingUsers(true);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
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

  function generateAddPassword() {
    const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%";
    let pass = "";
    for (let i = 0; i < 12; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setAddPassword(pass);
  }

  function handleStartReset(user: AdminUserRecord) {
    setSelectedUser(user);
    setShowBulkDeleteConfirm(false);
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

  async function handleAddUserSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!addName.trim() || !addUsername.trim() || !addPassword) {
      setAddError("Please fill in all required fields.");
      return;
    }

    setAddingUser(true);
    setAddError(null);

    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: addName.trim(),
          username: addUsername.trim(),
          password: addPassword,
          role: addRole,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setAddError(data.error || "Failed to create user account.");
        return;
      }

      setCreatedUserCredentials({
        name: addName.trim(),
        username: addUsername.trim(),
        password: addPassword,
      });

      await loadUsers();
    } catch {
      setAddError("Network error while creating user account.");
    } finally {
      setAddingUser(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingUser) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/users/${deletingUser.id}`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setDeleteError(data.error || "Failed to delete user account.");
        return;
      }

      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deletingUser.id);
        return next;
      });
      setDeletingUser(null);
      await loadUsers();
    } catch {
      setDeleteError("Network error while deleting user account.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleConfirmBulkDelete() {
    if (selectedIds.size === 0) return;
    setBulkDeleting(true);
    setBulkDeleteError(null);

    try {
      const res = await fetch("/api/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setBulkDeleteError(data.error || "Failed to delete selected accounts.");
        return;
      }

      setSelectedIds(new Set());
      setShowBulkDeleteConfirm(false);
      await loadUsers();
    } catch {
      setBulkDeleteError("Network error while deleting accounts.");
    } finally {
      setBulkDeleting(false);
    }
  }

  function handleStartChangeRole(u: AdminUserRecord) {
    setSelectedUser(null);
    setDeletingUser(null);
    setShowAddUser(false);
    setShowBulkDeleteConfirm(false);
    setRoleError(null);
    setRoleSuccess(null);
    setRoleUser(u);
    setTargetRole(u.role === "admin" ? "member" : "admin");
  }

  async function handleConfirmRoleChange() {
    if (!roleUser) return;
    setSavingRole(true);
    setRoleError(null);
    setRoleSuccess(null);

    try {
      const res = await fetch(`/api/users/${roleUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: targetRole }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setRoleError(data.error || "Failed to update user role.");
        return;
      }

      setRoleSuccess(`Successfully changed @${roleUser.username}'s role to ${targetRole.toUpperCase()}`);
      setUsers((prev) =>
        prev.map((u) => (u.id === roleUser.id ? { ...u, role: targetRole } : u))
      );

      setTimeout(() => {
        setRoleUser(null);
        setRoleSuccess(null);
      }, 1400);
    } catch {
      setRoleError("Network error while updating user role.");
    } finally {
      setSavingRole(false);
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

  // Selectable users excludes self (admin cannot delete their own active session)
  const selectableUsers = filteredUsers.filter((u) => u.id !== currentUserId);
  const allSelected = selectableUsers.length > 0 && selectableUsers.every((u) => selectedIds.has(u.id));
  const someSelected = selectableUsers.some((u) => selectedIds.has(u.id)) && !allSelected;

  function handleToggleSelectAll() {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectableUsers.map((u) => u.id)));
    }
  }

  function handleToggleSelectRow(userId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  }

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog admin-users-modal"
      style={{
        maxWidth: "640px",
        width: "100%",
        maxHeight: "85vh",
        display: "flex",
        flexDirection: "column",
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
      <div
        style={{
          padding: "24px 26px",
          display: "flex",
          flexDirection: "column",
          maxHeight: "85vh",
          overflowY: "auto",
          boxSizing: "border-box",
        }}
      >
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
                Manage team accounts, add or bulk delete members, and reset credentials.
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

        {/* Search & Actions Bar */}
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

          <button
            type="button"
            onClick={() => {
              setSelectedUser(null);
              setDeletingUser(null);
              setShowBulkDeleteConfirm(false);
              setShowAddUser((prev) => {
                const next = !prev;
                if (next) {
                  setAddName("");
                  setAddUsername("");
                  setAddRole("member");
                  setAddError(null);
                  setCreatedUserCredentials(null);
                  generateAddPassword();
                }
                return next;
              });
            }}
            className="button primary small"
            style={{
              padding: "7px 12px",
              fontSize: "12px",
              gap: "5px",
              whiteSpace: "nowrap",
            }}
          >
            <UserPlus size={13} />
            <span>{showAddUser ? "Close Form" : "Add User"}</span>
          </button>
        </div>

        {/* Add User Panel */}
        {showAddUser && (
          <div
            style={{
              padding: "16px 18px",
              borderRadius: "10px",
              background: "var(--surface-subtle)",
              border: "1px solid var(--accent)",
              marginBottom: "16px",
              animation: "fadeIn 150ms ease",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span
                  style={{
                    display: "grid",
                    placeItems: "center",
                    width: "24px",
                    height: "24px",
                    borderRadius: "6px",
                    background: "var(--accent-subtle)",
                    color: "var(--accent-strong)",
                  }}
                >
                  <UserPlus size={13} />
                </span>
                <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text)" }}>
                  Add New Team Member
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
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

            {addError && (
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
                  marginBottom: "12px",
                }}
              >
                <AlertCircle size={14} />
                <span>{addError}</span>
              </div>
            )}

            {createdUserCredentials ? (
              <div
                style={{
                  padding: "14px",
                  borderRadius: "8px",
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  color: "#166534",
                  fontSize: "12px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 700, marginBottom: "6px" }}>
                  <CheckCircle2 size={16} color="#16a34a" /> Team member created successfully!
                </div>
                <p style={{ margin: "0 0 10px 0", color: "#15803d" }}>
                  Credentials for <strong>{createdUserCredentials.name}</strong>:
                </p>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                    background: "white",
                    padding: "10px 12px",
                    borderRadius: "6px",
                    border: "1px solid #86efac",
                    marginBottom: "12px",
                  }}
                >
                  <div>
                    <span style={{ color: "var(--muted)", fontSize: "11px" }}>Username:</span>{" "}
                    <strong>@{createdUserCredentials.username}</strong>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ color: "var(--muted)", fontSize: "11px" }}>Password:</span>{" "}
                    <code style={{ fontWeight: 700, color: "#14532d", fontSize: "13px" }}>
                      {createdUserCredentials.password}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          `Username: ${createdUserCredentials.username}\nPassword: ${createdUserCredentials.password}`
                        );
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="button secondary small"
                      style={{ padding: "2px 8px", fontSize: "10px", gap: "4px" }}
                    >
                      {copied ? <Check size={11} color="#16a34a" /> : <Copy size={11} />}
                      <span>{copied ? "Copied" : "Copy Credentials"}</span>
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCreatedUserCredentials(null);
                    setAddName("");
                    setAddUsername("");
                    generateAddPassword();
                  }}
                  className="button secondary small"
                  style={{ fontSize: "11px" }}
                >
                  Add Another User
                </button>
              </div>
            ) : (
              <form onSubmit={handleAddUserSubmit}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "10px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "var(--muted)", marginBottom: "4px" }}>
                      Display Name *
                    </label>
                    <input
                      type="text"
                      value={addName}
                      onChange={(e) => setAddName(e.target.value)}
                      placeholder="e.g. Alex Morgan"
                      required
                      maxLength={60}
                      style={{
                        width: "100%",
                        padding: "7px 10px",
                        fontSize: "12px",
                        borderRadius: "6px",
                        border: "1px solid var(--border)",
                        background: "var(--surface)",
                        color: "var(--text)",
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "var(--muted)", marginBottom: "4px" }}>
                      Username * (Unique)
                    </label>
                    <div style={{ position: "relative" }}>
                      <span
                        style={{
                          position: "absolute",
                          left: "9px",
                          top: "50%",
                          transform: "translateY(-50%)",
                          fontSize: "12px",
                          color: "var(--muted)",
                          fontWeight: 600,
                        }}
                      >
                        @
                      </span>
                      <input
                        type="text"
                        value={addUsername}
                        onChange={(e) => setAddUsername(e.target.value.toLowerCase().replace(/\s+/g, ""))}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder="username"
                        required
                        minLength={3}
                        maxLength={30}
                        style={{
                          width: "100%",
                          padding: "7px 10px 7px 24px",
                          fontSize: "12px",
                          borderRadius: "6px",
                          border: "1px solid var(--border)",
                          background: "var(--surface)",
                          color: "var(--text)",
                          fontFamily: "monospace",
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "14px" }}>
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                      <label style={{ fontSize: "11px", fontWeight: 600, color: "var(--muted)" }}>
                        Temporary Password *
                      </label>
                      <button
                        type="button"
                        onClick={generateAddPassword}
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--accent)",
                          fontSize: "10px",
                          fontWeight: 600,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "3px",
                          padding: 0,
                        }}
                      >
                        <Sparkles size={10} /> Auto-Generate
                      </button>
                    </div>
                    <input
                      type="text"
                      value={addPassword}
                      onChange={(e) => setAddPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                      minLength={6}
                      style={{
                        width: "100%",
                        padding: "7px 10px",
                        fontSize: "12px",
                        borderRadius: "6px",
                        border: "1px solid var(--border)",
                        background: "var(--surface)",
                        color: "var(--text)",
                        fontFamily: "monospace",
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "var(--muted)", marginBottom: "4px" }}>
                      Role
                    </label>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <button
                        type="button"
                        onClick={() => setAddRole("member")}
                        style={{
                          flex: 1,
                          padding: "6px 8px",
                          borderRadius: "6px",
                          fontSize: "11px",
                          fontWeight: 600,
                          cursor: "pointer",
                          border: addRole === "member" ? "1.5px solid var(--accent)" : "1px solid var(--border)",
                          background: addRole === "member" ? "var(--accent-subtle)" : "var(--surface)",
                          color: addRole === "member" ? "var(--accent-strong)" : "var(--muted)",
                          transition: "all 120ms ease",
                        }}
                      >
                        Member
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddRole("admin")}
                        style={{
                          flex: 1,
                          padding: "6px 8px",
                          borderRadius: "6px",
                          fontSize: "11px",
                          fontWeight: 600,
                          cursor: "pointer",
                          border: addRole === "admin" ? "1.5px solid var(--accent)" : "1px solid var(--border)",
                          background: addRole === "admin" ? "var(--accent-subtle)" : "var(--surface)",
                          color: addRole === "admin" ? "var(--accent-strong)" : "var(--muted)",
                          transition: "all 120ms ease",
                        }}
                      >
                        Admin
                      </button>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={() => setShowAddUser(false)}
                    className="button ghost small"
                    disabled={addingUser}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="button primary small"
                    disabled={addingUser}
                    style={{ gap: "5px" }}
                  >
                    {addingUser ? (
                      <>
                        <LoaderCircle size={13} className="spin" />
                        <span>Creating…</span>
                      </>
                    ) : (
                      <>
                        <UserPlus size={13} />
                        <span>Create Member</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Single Delete Confirmation Card */}
        {deletingUser && (
          <div
            style={{
              padding: "16px 18px",
              borderRadius: "10px",
              background: "#fff5f5",
              border: "1px solid #fecaca",
              marginBottom: "16px",
              animation: "fadeIn 150ms ease",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: "10px", marginBottom: "12px" }}>
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: "28px",
                  height: "28px",
                  borderRadius: "7px",
                  background: "#fee2e2",
                  color: "#dc2626",
                  flexShrink: 0,
                  marginTop: "2px",
                }}
              >
                <Trash2 size={15} />
              </span>
              <div>
                <div style={{ fontSize: "14px", fontWeight: 700, color: "#991b1b" }}>
                  Delete User Account?
                </div>
                <div style={{ fontSize: "12px", color: "#7f1d1d", marginTop: "2px", lineHeight: "1.4" }}>
                  Are you sure you want to permanently delete <strong>@{deletingUser.username}</strong> ({deletingUser.name})?
                  This action cannot be undone and will immediately revoke their access. Any schemas owned by this user will be safely preserved under your admin account.
                </div>
              </div>
            </div>

            {deleteError && (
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
                  marginBottom: "12px",
                }}
              >
                <AlertCircle size={14} />
                <span>{deleteError}</span>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="button ghost small"
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="button small"
                disabled={deleting}
                style={{
                  background: "#dc2626",
                  color: "white",
                  border: "1px solid #b91c1c",
                  gap: "5px",
                  padding: "6px 12px",
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                {deleting ? (
                  <>
                    <LoaderCircle size={13} className="spin" />
                    <span>Deleting…</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={13} />
                    <span>Confirm Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Bulk Delete Confirmation Card */}
        {showBulkDeleteConfirm && selectedIds.size > 0 && (
          <div
            style={{
              padding: "16px 18px",
              borderRadius: "10px",
              background: "#fff5f5",
              border: "1px solid #fecaca",
              marginBottom: "16px",
              animation: "fadeIn 150ms ease",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: "10px", marginBottom: "12px" }}>
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: "28px",
                  height: "28px",
                  borderRadius: "7px",
                  background: "#fee2e2",
                  color: "#dc2626",
                  flexShrink: 0,
                  marginTop: "2px",
                }}
              >
                <Trash2 size={15} />
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: "14px", fontWeight: 700, color: "#991b1b" }}>
                  Delete {selectedIds.size} User {selectedIds.size === 1 ? "Account" : "Accounts"}?
                </div>
                <div style={{ fontSize: "12px", color: "#7f1d1d", marginTop: "3px", lineHeight: "1.4" }}>
                  Are you sure you want to permanently delete these <strong>{selectedIds.size}</strong> selected accounts?
                  This action cannot be undone and will immediately revoke their access. Any schemas owned by these users will be safely transferred to your admin account.
                </div>
              </div>
            </div>

            {bulkDeleteError && (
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
                  marginBottom: "12px",
                }}
              >
                <AlertCircle size={14} />
                <span>{bulkDeleteError}</span>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button
                type="button"
                onClick={() => setShowBulkDeleteConfirm(false)}
                className="button ghost small"
                disabled={bulkDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDelete}
                className="button small"
                disabled={bulkDeleting}
                style={{
                  background: "#dc2626",
                  color: "white",
                  border: "1px solid #b91c1c",
                  gap: "5px",
                  padding: "6px 14px",
                  fontSize: "12px",
                  cursor: "pointer",
                  fontWeight: 600,
                }}
              >
                {bulkDeleting ? (
                  <>
                    <LoaderCircle size={13} className="spin" />
                    <span>Deleting…</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={13} />
                    <span>Confirm Delete ({selectedIds.size})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Role Elevation / Change Confirmation Card */}
        {roleUser && (
          <div
            style={{
              padding: "16px 18px",
              borderRadius: "10px",
              background: targetRole === "admin" ? "var(--accent-subtle)" : "#fefce8",
              border: `1px solid ${targetRole === "admin" ? "var(--border)" : "#fef08a"}`,
              marginBottom: "16px",
              animation: "fadeIn 150ms ease",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: "10px", marginBottom: "12px" }}>
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: "32px",
                  height: "32px",
                  borderRadius: "8px",
                  background: targetRole === "admin" ? "var(--accent)" : "#ca8a04",
                  color: "white",
                  flexShrink: 0,
                  marginTop: "2px",
                }}
              >
                {targetRole === "admin" ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text)" }}>
                  {targetRole === "admin"
                    ? `Elevate @${roleUser.username} to Administrator?`
                    : `Demote @${roleUser.username} to Member?`}
                </div>
                <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "3px", lineHeight: "1.4" }}>
                  {targetRole === "admin"
                    ? `Grant administrative privileges to ${roleUser.name} (@${roleUser.username})? Admins can manage team accounts, elevate roles, reset credentials, delete accounts, and manage pull requests.`
                    : `Demote ${roleUser.name} (@${roleUser.username}) from Administrator to Member? They will no longer have access to team management, role elevation, or admin settings.`}
                </div>

                {/* Role Switcher Pill Buttons */}
                <div style={{ display: "inline-flex", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "6px", padding: "2px", gap: "2px", marginTop: "10px" }}>
                  <button
                    type="button"
                    onClick={() => setTargetRole("member")}
                    style={{
                      padding: "4px 12px",
                      borderRadius: "4px",
                      fontSize: "12px",
                      fontWeight: 600,
                      border: "none",
                      cursor: "pointer",
                      background: targetRole === "member" ? "var(--surface-subtle)" : "transparent",
                      color: targetRole === "member" ? "var(--text)" : "var(--muted)",
                      transition: "all 120ms ease",
                    }}
                  >
                    Member
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetRole("admin")}
                    style={{
                      padding: "4px 12px",
                      borderRadius: "4px",
                      fontSize: "12px",
                      fontWeight: 600,
                      border: "none",
                      cursor: "pointer",
                      background: targetRole === "admin" ? "var(--accent)" : "transparent",
                      color: targetRole === "admin" ? "white" : "var(--muted)",
                      transition: "all 120ms ease",
                    }}
                  >
                    Admin
                  </button>
                </div>
              </div>
            </div>

            {roleError && (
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
                  marginBottom: "12px",
                }}
              >
                <AlertCircle size={14} />
                <span>{roleError}</span>
              </div>
            )}

            {roleSuccess && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "8px 10px",
                  borderRadius: "6px",
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  color: "#166534",
                  fontSize: "12px",
                  marginBottom: "12px",
                }}
              >
                <CheckCircle2 size={14} color="#16a34a" />
                <span>{roleSuccess}</span>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button
                type="button"
                onClick={() => setRoleUser(null)}
                className="button ghost small"
                disabled={savingRole}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRoleChange}
                className="button primary small"
                disabled={savingRole || targetRole === roleUser.role}
                style={{
                  gap: "5px",
                  background: targetRole === "admin" ? "var(--accent)" : "#ca8a04",
                  borderColor: targetRole === "admin" ? "var(--accent-strong)" : "#a16207",
                }}
              >
                {savingRole ? (
                  <>
                    <LoaderCircle size={13} className="spin" />
                    <span>Updating…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={13} />
                    <span>Confirm {targetRole === "admin" ? "Elevate to Admin" : "Demote to Member"}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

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

        {/* Select All & Selection Actions Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 12px",
            background: selectedIds.size > 0 ? "var(--accent-subtle)" : "var(--surface-subtle)",
            border: "1px solid var(--border)",
            borderBottom: "none",
            borderRadius: "8px 8px 0 0",
            fontSize: "12px",
            transition: "all 120ms ease",
          }}
        >
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              cursor: selectableUsers.length > 0 ? "pointer" : "default",
              userSelect: "none",
            }}
          >
            <input
              type="checkbox"
              ref={(el) => {
                if (el) el.indeterminate = someSelected;
              }}
              checked={allSelected}
              onChange={handleToggleSelectAll}
              disabled={selectableUsers.length === 0}
              style={{
                width: "15px",
                height: "15px",
                accentColor: "var(--accent)",
                cursor: selectableUsers.length > 0 ? "pointer" : "default",
              }}
            />
            <span style={{ fontWeight: 600, color: "var(--text)", fontSize: "12px" }}>
              Select All {selectableUsers.length > 0 ? `(${selectableUsers.length})` : ""}
            </span>
          </label>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {selectedIds.size > 0 ? (
              <>
                <span style={{ fontSize: "11px", color: "var(--accent-strong)", fontWeight: 600 }}>
                  {selectedIds.size} selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="button ghost small"
                  style={{ padding: "2px 7px", fontSize: "11px" }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUser(null);
                    setShowAddUser(false);
                    setDeletingUser(null);
                    setBulkDeleteError(null);
                    setShowBulkDeleteConfirm(true);
                  }}
                  className="button small"
                  style={{
                    background: "#dc2626",
                    color: "white",
                    border: "1px solid #b91c1c",
                    padding: "3px 9px",
                    fontSize: "11px",
                    gap: "4px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                  title="Delete all selected accounts"
                >
                  <Trash2 size={12} />
                  <span>Delete Selected ({selectedIds.size})</span>
                </button>
              </>
            ) : (
              <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                {filteredUsers.length} total
              </span>
            )}
          </div>
        </div>

        {/* User list */}
        <div
          style={{
            maxHeight: "320px",
            overflowY: "auto",
            border: "1px solid var(--border)",
            borderRadius: "0 0 8px 8px",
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
              const isSelf = u.id === currentUserId || (Boolean(currentUser?.id) && u.id === currentUser?.id);
              const displayName = isSelf && currentUser?.name ? currentUser.name : u.name;
              const displayUsername = isSelf && currentUser?.username ? currentUser.username : u.username;
              const isSso = u.auth_provider === "microsoft";
              const isSelected = selectedIds.has(u.id);

              return (
                <div
                  key={u.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 14px",
                    borderBottom: idx < filteredUsers.length - 1 ? "1px solid var(--border)" : "none",
                    background:
                      selectedUser?.id === u.id
                        ? "var(--accent-subtle)"
                        : deletingUser?.id === u.id
                        ? "#fef2f2"
                        : isSelected
                        ? "var(--accent-subtle)"
                        : "var(--surface)",
                    transition: "background 100ms ease",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    {/* Checkbox for row selection */}
                    {isSelf ? (
                      <span
                        style={{
                          width: "15px",
                          height: "15px",
                          display: "inline-block",
                          flexShrink: 0,
                        }}
                        title="Your own account cannot be deleted"
                      />
                    ) : (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelectRow(u.id)}
                        style={{
                          width: "15px",
                          height: "15px",
                          accentColor: "var(--accent)",
                          cursor: "pointer",
                          flexShrink: 0,
                        }}
                        title={`Select @${displayUsername} for deletion`}
                      />
                    )}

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
                        flexShrink: 0,
                      }}
                    >
                      {displayName[0]?.toUpperCase() || "U"}
                    </div>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--text)" }}>
                          {displayName}
                        </span>
                        {isSelf && (
                          <span style={{ fontSize: "10px", color: "var(--muted)", fontStyle: "italic" }}>
                            (You)
                          </span>
                        )}
                        <span
                          onClick={() => {
                            if (!isSelf) handleStartChangeRole(u);
                          }}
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
                            cursor: isSelf ? "default" : "pointer",
                            transition: "all 120ms ease",
                          }}
                          title={isSelf ? "Your current role" : `Click to change role for @${displayUsername}`}
                        >
                          {u.role}
                        </span>
                        {isSso && (
                          <span style={{ fontSize: "9px", padding: "1px 5px", borderRadius: "3px", background: "#eff6ff", color: "#2563eb", fontWeight: 600 }}>
                            Microsoft SSO
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: "11px", color: "var(--muted)", fontWeight: 500, marginTop: "2px" }}>
                        @{displayUsername}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    {isSelf ? (
                      <span
                        style={{ fontSize: "11px", color: "var(--muted)", fontStyle: "italic" }}
                      >
                        Your Account
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleStartChangeRole(u)}
                          className="button secondary small"
                          style={{
                            padding: "4px 8px",
                            fontSize: "11px",
                            gap: "4px",
                            color: u.role === "admin" ? "var(--text)" : "var(--accent-strong)",
                            background: u.role === "admin" ? "var(--surface)" : "var(--accent-subtle)",
                            border: "1px solid var(--border)",
                          }}
                          title={u.role === "admin" ? `Demote @${displayUsername} to Member` : `Elevate @${displayUsername} to Admin`}
                        >
                          <ShieldCheck size={12} color={u.role === "admin" ? "var(--muted)" : "var(--accent)"} />
                          <span>{u.role === "admin" ? "Demote" : "Elevate"}</span>
                        </button>

                        {!isSso ? (
                          <button
                            type="button"
                            onClick={() => {
                              setShowAddUser(false);
                              setDeletingUser(null);
                              setShowBulkDeleteConfirm(false);
                              handleStartReset(u);
                            }}
                            className="button secondary small"
                            style={{ padding: "4px 9px", fontSize: "11px", gap: "4px" }}
                            title={`Reset password for @${u.username}`}
                          >
                            <KeyRound size={12} color="var(--accent)" />
                            <span>Reset Password</span>
                          </button>
                        ) : (
                          <span
                            style={{ fontSize: "11px", color: "var(--muted)", marginRight: "4px" }}
                            title="Managed in Azure AD"
                          >
                            SSO Managed
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUser(null);
                            setShowAddUser(false);
                            setShowBulkDeleteConfirm(false);
                            setDeleteError(null);
                            setDeletingUser(u);
                          }}
                          style={{
                            background: "transparent",
                            border: "1px solid var(--border)",
                            borderRadius: "5px",
                            padding: "4px 7px",
                            fontSize: "11px",
                            color: "#dc2626",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            transition: "all 120ms ease",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = "#fef2f2";
                            e.currentTarget.style.borderColor = "#fca5a5";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = "transparent";
                            e.currentTarget.style.borderColor = "var(--border)";
                          }}
                          title={`Delete user @${u.username}`}
                        >
                          <Trash2 size={12} />
                          <span>Delete</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "16px" }}>
          <span style={{ fontSize: "11px", color: "var(--muted)" }}>
            {selectedIds.size > 0 ? `${selectedIds.size} selected · ` : ""}
            {filteredUsers.length} total {filteredUsers.length === 1 ? "account" : "accounts"}
          </span>
          <button type="button" className="button ghost" onClick={onClose} style={{ fontSize: "12px" }}>
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}
