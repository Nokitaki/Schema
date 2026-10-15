"use client";

import { useState, useEffect, useRef } from "react";
import {
  X,
  AtSign,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Check,
} from "lucide-react";

interface EditUsernameModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: { id: string; name: string; username: string; role?: string } | null;
  targetUser?: { id: string; name: string; username: string; role?: string } | null;
  onSuccess?: (updatedUser: { id: string; name: string; username: string; role?: string; auth_provider?: string }) => void;
}

export function EditUsernameModal({
  isOpen,
  onClose,
  currentUser,
  targetUser,
  onSuccess,
}: EditUsernameModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const activeUser = targetUser || currentUser;

  const [newUsername, setNewUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Sync native dialog
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) dialog.showModal();
      setNewUsername(activeUser?.username || "");
      setError(null);
      setSuccess(false);
    } else {
      if (dialog.open) dialog.close();
    }
  }, [isOpen, activeUser]);

  const cleanInput = newUsername.trim().toLowerCase();
  const isChanged = Boolean(cleanInput && cleanInput !== activeUser?.username?.toLowerCase());
  const isValidLength = cleanInput.length >= 3 && cleanInput.length <= 30;
  const isValidChars = /^[a-z0-9._-]+$/.test(cleanInput);
  const canSubmit = isChanged && isValidLength && isValidChars && !loading;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!cleanInput) {
      setError("Please enter a username.");
      return;
    }

    if (cleanInput.length < 3) {
      setError("Username must be at least 3 characters.");
      return;
    }

    if (cleanInput.length > 30) {
      setError("Username must be at most 30 characters.");
      return;
    }

    if (!isValidChars) {
      setError("Username can only contain letters, numbers, periods, hyphens, and underscores.");
      return;
    }

    if (!isChanged) {
      setError("New username must be different from current username.");
      return;
    }

    setLoading(true);

    try {
      // If editing another user via targetUser, use /api/users/[id], otherwise /api/auth/username
      const endpoint = targetUser && targetUser.id !== currentUser?.id
        ? `/api/users/${targetUser.id}`
        : "/api/auth/username";

      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: cleanInput }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error || "Failed to update username.");
        return;
      }

      setSuccess(true);
      if (onSuccess) {
        onSuccess(data.user);
      }

      setTimeout(() => {
        onClose();
      }, 1200);
    } catch {
      setError("Network error while updating username. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!isOpen || !activeUser) return null;

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog"
      style={{
        maxWidth: "420px",
        width: "100%",
        borderRadius: "14px",
        border: "1px solid var(--border)",
        background: "var(--surface)",
        padding: 0,
        boxShadow: "0 20px 48px rgba(18, 38, 28, 0.22), 0 4px 12px rgba(0, 0, 0, 0.08)",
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
              <AtSign size={18} />
            </span>
            <div>
              <h2 style={{ fontSize: "17px", fontWeight: 700, color: "var(--text)", margin: 0, letterSpacing: "-0.3px" }}>
                Edit Username
              </h2>
              <p style={{ fontSize: "12px", color: "var(--muted)", margin: "2px 0 0" }}>
                Update handle for <strong>{activeUser.name}</strong>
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

        {/* Current Handle Pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 12px",
            background: "var(--surface-subtle)",
            border: "1px solid var(--border)",
            borderRadius: "8px",
            marginBottom: "16px",
            fontSize: "12px",
          }}
        >
          <span style={{ color: "var(--muted)" }}>Current Handle</span>
          <span style={{ fontWeight: 600, color: "var(--text)" }}>@{activeUser.username}</span>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 12px",
              borderRadius: "8px",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#b91c1c",
              fontSize: "12px",
              marginBottom: "16px",
            }}
          >
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Success Alert */}
        {success && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 12px",
              borderRadius: "8px",
              background: "#f0fdf4",
              border: "1px solid #bbf7d0",
              color: "#15803d",
              fontSize: "12px",
              marginBottom: "16px",
            }}
          >
            <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
            <span>Username successfully updated to @{cleanInput}!</span>
          </div>
        )}

        {/* Edit Form */}
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label
              htmlFor="new-username-input"
              style={{
                display: "block",
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text)",
                marginBottom: "6px",
              }}
            >
              New Username
            </label>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                border: "1px solid var(--border)",
                borderRadius: "8px",
                padding: "0 10px",
                background: "var(--surface)",
                transition: "border-color 140ms ease",
              }}
            >
              <span style={{ color: "var(--muted)", fontWeight: 600, marginRight: "4px", fontSize: "13px" }}>@</span>
              <input
                id="new-username-input"
                type="text"
                placeholder="newusername"
                value={newUsername}
                onChange={(e) => {
                  setNewUsername(e.target.value.toLowerCase().replace(/\s+/g, ""));
                  setError(null);
                }}
                autoCapitalize="none"
                autoCorrect="off"
                autoFocus
                disabled={loading || success}
                autoComplete="off"
                spellCheck={false}
                style={{
                  width: "100%",
                  border: "none",
                  outline: "none",
                  padding: "9px 0",
                  fontSize: "13px",
                  color: "var(--text)",
                  background: "transparent",
                }}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "5px" }}>
              <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                3–30 characters. Letters, numbers, ., -, _
              </span>
              {cleanInput && (
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 500,
                    color: !isValidLength || !isValidChars ? "#ef4444" : isChanged ? "var(--accent-strong)" : "var(--muted)",
                  }}
                >
                  {cleanInput === activeUser.username.toLowerCase()
                    ? "Current username"
                    : !isValidLength
                    ? `${cleanInput.length}/30 (min 3)`
                    : !isValidChars
                    ? "Invalid characters"
                    : "Available format"}
                </span>
              )}
            </div>
          </div>

          {/* Live Preview */}
          {cleanInput && isChanged && isValidLength && isValidChars && (
            <div
              style={{
                padding: "8px 12px",
                background: "var(--accent-subtle)",
                borderRadius: "8px",
                border: "1px solid var(--accent-subtle)",
                fontSize: "12px",
                color: "var(--accent-strong)",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <span>Preview:</span>
              <strong style={{ letterSpacing: "-0.2px" }}>@{cleanInput}</strong>
            </div>
          )}

          {/* Action Buttons */}
          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end", marginTop: "10px" }}>
            <button
              type="button"
              className="button secondary"
              onClick={onClose}
              disabled={loading}
              style={{ padding: "8px 14px", fontSize: "12px" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="button primary"
              disabled={!canSubmit || success}
              style={{
                padding: "8px 16px",
                fontSize: "12px",
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                opacity: !canSubmit || success ? 0.6 : 1,
                cursor: !canSubmit || success ? "not-allowed" : "pointer",
              }}
            >
              {loading ? (
                <>
                  <LoaderCircle size={14} className="spin" />
                  <span>Saving…</span>
                </>
              ) : success ? (
                <>
                  <Check size={14} />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Check size={14} />
                  <span>Save Username</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
