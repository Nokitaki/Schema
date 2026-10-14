"use client";

import { useState, useEffect, useRef } from "react";
import {
  X,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
} from "lucide-react";

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({ isOpen, onClose }: ChangePasswordModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Sync native dialog
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) dialog.showModal();
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setError(null);
      setSuccess(false);
    } else {
      if (dialog.open) dialog.close();
    }
  }, [isOpen]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError("Please fill in all fields.");
      return;
    }

    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    if (currentPassword === newPassword) {
      setError("New password must be different from your current password.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error || "Failed to update password.");
        return;
      }

      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1600);
    } catch {
      setError("Network error while updating password. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!isOpen) return null;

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
              <KeyRound size={18} />
            </span>
            <div>
              <h2 style={{ fontSize: "17px", fontWeight: 700, color: "var(--text)", margin: 0, letterSpacing: "-0.3px" }}>
                Change Password
              </h2>
              <p style={{ fontSize: "12px", color: "var(--muted)", margin: "2px 0 0" }}>
                Update your account password.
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

        {/* Success message */}
        {success ? (
          <div
            style={{
              padding: "24px 16px",
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "10px",
            }}
          >
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                background: "#dcfce7",
                color: "#16a34a",
                display: "grid",
                placeItems: "center",
              }}
            >
              <CheckCircle2 size={26} />
            </div>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 600, color: "var(--text)" }}>
              Password Changed!
            </h3>
            <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)" }}>
              Your account password has been successfully updated.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {/* Error Notification */}
            {error && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "9px 12px",
                  borderRadius: "8px",
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  color: "#b91c1c",
                  fontSize: "12px",
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            {/* Current Password */}
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "var(--text)", marginBottom: "5px" }}>
                Current Password
              </label>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  border: "1px solid var(--border)",
                  borderRadius: "6px",
                  padding: "0 10px",
                  background: "var(--surface)",
                }}
              >
                <Lock size={15} style={{ color: "var(--muted)", marginRight: "8px" }} />
                <input
                  type={showCurrentPassword ? "text" : "password"}
                  placeholder="Enter current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  required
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
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    color: "var(--muted)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  {showCurrentPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* New Password */}
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "var(--text)", marginBottom: "5px" }}>
                New Password
              </label>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  border: "1px solid var(--border)",
                  borderRadius: "6px",
                  padding: "0 10px",
                  background: "var(--surface)",
                }}
              >
                <Lock size={15} style={{ color: "var(--muted)", marginRight: "8px" }} />
                <input
                  type={showNewPassword ? "text" : "password"}
                  placeholder="At least 6 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                  minLength={6}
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
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    color: "var(--muted)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* Confirm New Password */}
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "var(--text)", marginBottom: "5px" }}>
                Confirm New Password
              </label>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  border: "1px solid var(--border)",
                  borderRadius: "6px",
                  padding: "0 10px",
                  background: "var(--surface)",
                }}
              >
                <Lock size={15} style={{ color: "var(--muted)", marginRight: "8px" }} />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  required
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
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    color: "var(--muted)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* Action buttons */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "8px" }}>
              <button
                type="button"
                className="button ghost"
                onClick={onClose}
                disabled={loading}
                style={{ padding: "8px 14px", fontSize: "13px" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="button primary"
                disabled={loading}
                style={{ padding: "8px 16px", fontSize: "13px", fontWeight: 600 }}
              >
                {loading ? (
                  <>
                    <LoaderCircle size={15} className="spin" />
                    <span>Updating…</span>
                  </>
                ) : (
                  <span>Update Password</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
