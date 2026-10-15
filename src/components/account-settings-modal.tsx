"use client";

import { useState, useEffect, useRef } from "react";
import {
  X,
  User as UserIcon,
  ShieldCheck,
  AtSign,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Check,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  KeyRound,
} from "lucide-react";

interface SafeUser {
  id: string;
  name: string;
  username: string;
  email?: string;
  role: string;
  auth_provider?: string;
}

interface AccountSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: SafeUser | null;
  initialTab?: "profile" | "security";
  onUserUpdated?: (updatedUser: SafeUser) => void;
}

export function AccountSettingsModal({
  isOpen,
  onClose,
  currentUser,
  initialTab = "profile",
  onUserUpdated,
}: AccountSettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeTab, setActiveTab] = useState<"profile" | "security">(initialTab);

  // Profile Form States
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  // Security Form States
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Track open state to only initialize fields on fresh open
  const wasOpenRef = useRef(false);

  // Sync dialog visibility and initialize form state on open
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) dialog.showModal();
      // Only reset/initialize if modal was just opened
      if (!wasOpenRef.current) {
        setActiveTab(initialTab);
        setName(currentUser?.name || "");
        setUsername(currentUser?.username || "");
        setProfileError(null);
        setProfileSuccess(null);

        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setPasswordError(null);
        setPasswordSuccess(null);
      }
    } else {
      if (dialog.open) dialog.close();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialTab, currentUser]);

  // Profile Validation
  const cleanName = name.trim();
  const cleanUsername = username.trim().toLowerCase();
  const isNameChanged = Boolean(cleanName && cleanName !== currentUser?.name);
  const isUsernameChanged = Boolean(cleanUsername && cleanUsername !== currentUser?.username?.toLowerCase());
  const hasProfileChanges = isNameChanged || isUsernameChanged;

  const isNameValid = cleanName.length >= 1 && cleanName.length <= 60;
  const isUsernameValidLength = cleanUsername.length >= 3 && cleanUsername.length <= 30;
  const isUsernameValidChars = /^[a-z0-9._-]+$/.test(cleanUsername);
  const isProfileFormValid = hasProfileChanges && isNameValid && isUsernameValidLength && isUsernameValidChars;

  // Security Validation
  const isCurrentPasswordFilled = Boolean(currentPassword);
  const isNewPasswordValidLength = newPassword.length >= 6;
  const isNewPasswordDifferent = Boolean(currentPassword && newPassword && currentPassword !== newPassword);
  const doPasswordsMatch = Boolean(newPassword && newPassword === confirmPassword);
  const isPasswordFormValid =
    isCurrentPasswordFilled && isNewPasswordValidLength && isNewPasswordDifferent && doPasswordsMatch;

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    if (!isNameValid) {
      setProfileError("Display name must be between 1 and 60 characters.");
      return;
    }

    if (!isUsernameValidLength) {
      setProfileError("Username must be between 3 and 30 characters.");
      return;
    }

    if (!isUsernameValidChars) {
      setProfileError("Username can only contain letters, numbers, periods, hyphens, and underscores.");
      return;
    }

    if (!hasProfileChanges) {
      setProfileError("No changes were made to your profile.");
      return;
    }

    setProfileSaving(true);

    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          username: cleanUsername,
        }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        setProfileError(data.error || "Failed to update profile.");
        return;
      }

      setProfileSuccess(data.message || "Profile updated successfully!");

      if (data.user) {
        setName(data.user.name);
        setUsername(data.user.username);
        onUserUpdated?.(data.user);
      }

      // Automatically close modal after brief confirmation, matching password flow
      setTimeout(() => {
        setProfileSuccess(null);
        onClose();
      }, 1500);
    } catch {
      setProfileError("Network error while updating profile. Please try again.");
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("Please fill in all password fields.");
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordError("New password must be different from your current password.");
      return;
    }

    setPasswordSaving(true);

    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        setPasswordError(data.error || "Failed to update password.");
        return;
      }

      setPasswordSuccess("Password updated successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      setTimeout(() => {
        setPasswordSuccess(null);
        onClose();
      }, 1600);
    } catch {
      setPasswordError("Network error while updating password. Please try again.");
    } finally {
      setPasswordSaving(false);
    }
  }

  const isMicrosoftUser = currentUser?.auth_provider === "microsoft";
  const userInitial = (cleanName || currentUser?.name || currentUser?.username || "U")[0].toUpperCase();

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      style={{
        border: "1px solid var(--border)",
        borderRadius: "14px",
        background: "var(--surface)",
        color: "var(--text)",
        boxShadow: "0 24px 60px rgba(0,0,0,0.22), 0 4px 12px rgba(0,0,0,0.08)",
        padding: 0,
        maxWidth: "480px",
        width: "92vw",
        margin: "auto",
        backdropFilter: "blur(4px)",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", maxHeight: "90vh", overflow: "hidden" }}>
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "16px 20px 14px",
            borderBottom: "1px solid var(--border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "8px",
                background: "var(--accent-subtle)",
                color: "var(--accent)",
                display: "grid",
                placeItems: "center",
              }}
            >
              <UserIcon size={16} />
            </div>
            <div>
              <h2 style={{ fontSize: "15px", fontWeight: 600, margin: 0, lineHeight: 1.2 }}>Account Settings</h2>
              <p style={{ fontSize: "12px", color: "var(--muted)", margin: "2px 0 0" }}>
                Manage your profile details and security
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              background: "none",
              border: "none",
              padding: "6px",
              cursor: "pointer",
              color: "var(--muted)",
              borderRadius: "6px",
              display: "grid",
              placeItems: "center",
              transition: "background 120ms ease, color 120ms ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--surface-subtle)";
              e.currentTarget.style.color = "var(--text)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "none";
              e.currentTarget.style.color = "var(--muted)";
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Switcher */}
        <div
          style={{
            display: "flex",
            padding: "8px 20px 0",
            borderBottom: "1px solid var(--border)",
            background: "var(--surface-subtle)",
            gap: "8px",
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 12px",
              background: "none",
              border: "none",
              borderBottom: activeTab === "profile" ? "2px solid var(--accent)" : "2px solid transparent",
              color: activeTab === "profile" ? "var(--text)" : "var(--muted)",
              fontWeight: activeTab === "profile" ? 600 : 500,
              fontSize: "13px",
              cursor: "pointer",
              marginBottom: "-1px",
              transition: "color 120ms ease",
            }}
          >
            <UserIcon size={14} color={activeTab === "profile" ? "var(--accent)" : "currentColor"} />
            <span>Profile</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("security")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 12px",
              background: "none",
              border: "none",
              borderBottom: activeTab === "security" ? "2px solid var(--accent)" : "2px solid transparent",
              color: activeTab === "security" ? "var(--text)" : "var(--muted)",
              fontWeight: activeTab === "security" ? 600 : 500,
              fontSize: "13px",
              cursor: "pointer",
              marginBottom: "-1px",
              transition: "color 120ms ease",
            }}
          >
            <KeyRound size={14} color={activeTab === "security" ? "var(--accent)" : "currentColor"} />
            <span>Security & Password</span>
          </button>
        </div>

        {/* Content Body */}
        <div style={{ padding: "18px 20px 20px", overflowY: "auto" }}>
          {/* TAB 1: PROFILE */}
          {activeTab === "profile" && (
            <form onSubmit={handleProfileSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Profile Card Preview */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px",
                  borderRadius: "10px",
                  background: "var(--surface-subtle)",
                  border: "1px solid var(--border)",
                }}
              >
                <div
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "50%",
                    background: "var(--accent)",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: "16px",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                    boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
                  }}
                >
                  {userInitial}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--text)" }}>
                    {cleanName || "Your Display Name"}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                    @{cleanUsername || "username"}
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "4px" }}>
                  <span
                    style={{
                      fontSize: "9px",
                      padding: "2px 6px",
                      borderRadius: "10px",
                      fontWeight: 600,
                      textTransform: "uppercase",
                      background: currentUser?.role === "admin" ? "var(--accent-subtle)" : "#eff6ff",
                      color: currentUser?.role === "admin" ? "var(--accent-strong)" : "#1d4ed8",
                    }}
                  >
                    {currentUser?.role || "member"}
                  </span>
                  {isMicrosoftUser && (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "3px",
                        fontSize: "9px",
                        color: "#2563eb",
                        background: "#eff6ff",
                        padding: "1px 6px",
                        borderRadius: "4px",
                      }}
                    >
                      <Sparkles size={9} /> SSO
                    </span>
                  )}
                </div>
              </div>

              {/* Display Name Input */}
              <div>
                <label
                  htmlFor="profile-display-name"
                  style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "6px" }}
                >
                  Display Name
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    id="profile-display-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (profileError) setProfileError(null);
                    }}
                    placeholder="Enter your display name"
                    maxLength={60}
                    style={{
                      width: "100%",
                      padding: "9px 12px 9px 34px",
                      borderRadius: "7px",
                      border: "1px solid var(--border)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "13px",
                      boxSizing: "border-box",
                      outline: "none",
                    }}
                  />
                  <UserIcon
                    size={14}
                    style={{
                      position: "absolute",
                      left: "11px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--muted)",
                      pointerEvents: "none",
                    }}
                  />
                </div>
                <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px" }}>
                  Your name displayed on schemas, reviews, and version histories (1–60 chars).
                </div>
              </div>

              {/* Username Input */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <label htmlFor="profile-username" style={{ fontSize: "12px", fontWeight: 600 }}>
                    Username <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <span style={{ fontSize: "11px", color: isUsernameChanged ? "var(--accent)" : "var(--muted)" }}>
                    {isUsernameChanged ? "Modified" : "Current"}
                  </span>
                </div>
                <div style={{ position: "relative" }}>
                  <input
                    id="profile-username"
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value.toLowerCase().replace(/\s+/g, ""));
                      if (profileError) setProfileError(null);
                    }}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="username"
                    maxLength={30}
                    style={{
                      width: "100%",
                      padding: "9px 12px 9px 30px",
                      borderRadius: "7px",
                      border: "1px solid var(--border)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      fontSize: "13px",
                      fontFamily: "var(--font-mono, monospace)",
                      boxSizing: "border-box",
                      outline: "none",
                    }}
                  />
                  <AtSign
                    size={13}
                    style={{
                      position: "absolute",
                      left: "10px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--muted)",
                      pointerEvents: "none",
                    }}
                  />
                </div>

                {/* Constraint Helpers */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      fontSize: "10px",
                      color: isUsernameValidLength ? "#059669" : "var(--muted)",
                      background: isUsernameValidLength ? "rgba(16,185,129,0.08)" : "var(--surface-subtle)",
                      padding: "2px 6px",
                      borderRadius: "4px",
                    }}
                  >
                    {isUsernameValidLength ? <Check size={10} /> : "•"} 3–30 characters
                  </span>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      fontSize: "10px",
                      color: isUsernameValidChars ? "#059669" : "var(--muted)",
                      background: isUsernameValidChars ? "rgba(16,185,129,0.08)" : "var(--surface-subtle)",
                      padding: "2px 6px",
                      borderRadius: "4px",
                    }}
                  >
                    {isUsernameValidChars ? <Check size={10} /> : "•"} letters, numbers, . _ -
                  </span>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      fontSize: "10px",
                      color: "var(--muted)",
                      background: "var(--surface-subtle)",
                      padding: "2px 6px",
                      borderRadius: "4px",
                    }}
                  >
                    Must be globally unique
                  </span>
                </div>
              </div>

              {/* Status Notifications */}
              {profileError && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "9px 12px",
                    borderRadius: "7px",
                    background: "#fef2f2",
                    border: "1px solid #fecaca",
                    color: "#dc2626",
                    fontSize: "12px",
                  }}
                >
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{profileError}</span>
                </div>
              )}

              {profileSuccess && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "9px 12px",
                    borderRadius: "7px",
                    background: "#ecfdf5",
                    border: "1px solid #a7f3d0",
                    color: "#059669",
                    fontSize: "12px",
                  }}
                >
                  <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                  <span>{profileSuccess}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                <button
                  type="button"
                  onClick={onClose}
                  className="button secondary small"
                  style={{ padding: "8px 14px", fontSize: "12px" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!isProfileFormValid || profileSaving}
                  className="button primary small"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "8px 16px",
                    fontSize: "12px",
                    fontWeight: 600,
                    opacity: !isProfileFormValid || profileSaving ? 0.6 : 1,
                    cursor: !isProfileFormValid || profileSaving ? "not-allowed" : "pointer",
                  }}
                >
                  {profileSaving ? (
                    <>
                      <LoaderCircle size={14} className="spin" />
                      <span>Saving…</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>Save Profile</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: SECURITY */}
          {activeTab === "security" && (
            <div>
              {isMicrosoftUser ? (
                <div
                  style={{
                    padding: "20px 16px",
                    borderRadius: "10px",
                    background: "var(--surface-subtle)",
                    border: "1px solid var(--border)",
                    textAlign: "center",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "10px",
                  }}
                >
                  <div
                    style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "50%",
                      background: "#eff6ff",
                      color: "#2563eb",
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <h4 style={{ margin: "0 0 4px", fontSize: "14px", fontWeight: 600 }}>Microsoft SSO Account</h4>
                    <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)", maxWidth: "340px", lineHeight: 1.5 }}>
                      Your account authenticates via Microsoft Single Sign-On. Passwords and two-factor authentication are
                      managed securely through your organization&apos;s Microsoft portal.
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handlePasswordSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                  {/* Current Password */}
                  <div>
                    <label
                      htmlFor="settings-current-password"
                      style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "6px" }}
                    >
                      Current Password
                    </label>
                    <div style={{ position: "relative" }}>
                      <input
                        id="settings-current-password"
                        type={showCurrentPassword ? "text" : "password"}
                        value={currentPassword}
                        onChange={(e) => {
                          setCurrentPassword(e.target.value);
                          if (passwordError) setPasswordError(null);
                        }}
                        placeholder="••••••••"
                        style={{
                          width: "100%",
                          padding: "9px 36px 9px 34px",
                          borderRadius: "7px",
                          border: "1px solid var(--border)",
                          background: "var(--surface)",
                          color: "var(--text)",
                          fontSize: "13px",
                          boxSizing: "border-box",
                          outline: "none",
                        }}
                      />
                      <Lock
                        size={14}
                        style={{
                          position: "absolute",
                          left: "11px",
                          top: "50%",
                          transform: "translateY(-50%)",
                          color: "var(--muted)",
                          pointerEvents: "none",
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        aria-label={showCurrentPassword ? "Hide password" : "Show password"}
                        style={{
                          position: "absolute",
                          right: "8px",
                          top: "50%",
                          transform: "translateY(-50%)",
                          background: "none",
                          border: "none",
                          color: "var(--muted)",
                          cursor: "pointer",
                          padding: "4px",
                        }}
                      >
                        {showCurrentPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  {/* New Password */}
                  <div>
                    <label
                      htmlFor="settings-new-password"
                      style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "6px" }}
                    >
                      New Password
                    </label>
                    <div style={{ position: "relative" }}>
                      <input
                        id="settings-new-password"
                        type={showNewPassword ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (passwordError) setPasswordError(null);
                        }}
                        placeholder="••••••••"
                        style={{
                          width: "100%",
                          padding: "9px 36px 9px 34px",
                          borderRadius: "7px",
                          border: "1px solid var(--border)",
                          background: "var(--surface)",
                          color: "var(--text)",
                          fontSize: "13px",
                          boxSizing: "border-box",
                          outline: "none",
                        }}
                      />
                      <Lock
                        size={14}
                        style={{
                          position: "absolute",
                          left: "11px",
                          top: "50%",
                          transform: "translateY(-50%)",
                          color: "var(--muted)",
                          pointerEvents: "none",
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        aria-label={showNewPassword ? "Hide password" : "Show password"}
                        style={{
                          position: "absolute",
                          right: "8px",
                          top: "50%",
                          transform: "translateY(-50%)",
                          background: "none",
                          border: "none",
                          color: "var(--muted)",
                          cursor: "pointer",
                          padding: "4px",
                        }}
                      >
                        {showNewPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  {/* Confirm New Password */}
                  <div>
                    <label
                      htmlFor="settings-confirm-password"
                      style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "6px" }}
                    >
                      Confirm New Password
                    </label>
                    <div style={{ position: "relative" }}>
                      <input
                        id="settings-confirm-password"
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (passwordError) setPasswordError(null);
                        }}
                        placeholder="••••••••"
                        style={{
                          width: "100%",
                          padding: "9px 36px 9px 34px",
                          borderRadius: "7px",
                          border: "1px solid var(--border)",
                          background: "var(--surface)",
                          color: "var(--text)",
                          fontSize: "13px",
                          boxSizing: "border-box",
                          outline: "none",
                        }}
                      />
                      <ShieldCheck
                        size={14}
                        style={{
                          position: "absolute",
                          left: "11px",
                          top: "50%",
                          transform: "translateY(-50%)",
                          color: "var(--muted)",
                          pointerEvents: "none",
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                        style={{
                          position: "absolute",
                          right: "8px",
                          top: "50%",
                          transform: "translateY(-50%)",
                          background: "none",
                          border: "none",
                          color: "var(--muted)",
                          cursor: "pointer",
                          padding: "4px",
                        }}
                      >
                        {showConfirmPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  {/* Validation Indicators */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        fontSize: "10px",
                        color: isNewPasswordValidLength ? "#059669" : "var(--muted)",
                        background: isNewPasswordValidLength ? "rgba(16,185,129,0.08)" : "var(--surface-subtle)",
                        padding: "2px 6px",
                        borderRadius: "4px",
                      }}
                    >
                      {isNewPasswordValidLength ? <Check size={10} /> : "•"} At least 6 characters
                    </span>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        fontSize: "10px",
                        color: doPasswordsMatch ? "#059669" : "var(--muted)",
                        background: doPasswordsMatch ? "rgba(16,185,129,0.08)" : "var(--surface-subtle)",
                        padding: "2px 6px",
                        borderRadius: "4px",
                      }}
                    >
                      {doPasswordsMatch ? <Check size={10} /> : "•"} Passwords match
                    </span>
                  </div>

                  {/* Status Notifications */}
                  {passwordError && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "9px 12px",
                        borderRadius: "7px",
                        background: "#fef2f2",
                        border: "1px solid #fecaca",
                        color: "#dc2626",
                        fontSize: "12px",
                      }}
                    >
                      <AlertCircle size={15} style={{ flexShrink: 0 }} />
                      <span>{passwordError}</span>
                    </div>
                  )}

                  {passwordSuccess && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "9px 12px",
                        borderRadius: "7px",
                        background: "#ecfdf5",
                        border: "1px solid #a7f3d0",
                        color: "#059669",
                        fontSize: "12px",
                      }}
                    >
                      <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                      <span>{passwordSuccess}</span>
                    </div>
                  )}

                  {/* Actions */}
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                    <button
                      type="button"
                      onClick={onClose}
                      className="button secondary small"
                      style={{ padding: "8px 14px", fontSize: "12px" }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!isPasswordFormValid || passwordSaving}
                      className="button primary small"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "8px 16px",
                        fontSize: "12px",
                        fontWeight: 600,
                        opacity: !isPasswordFormValid || passwordSaving ? 0.6 : 1,
                        cursor: !isPasswordFormValid || passwordSaving ? "not-allowed" : "pointer",
                      }}
                    >
                      {passwordSaving ? (
                        <>
                          <LoaderCircle size={14} className="spin" />
                          <span>Updating…</span>
                        </>
                      ) : (
                        <>
                          <KeyRound size={14} />
                          <span>Update Password</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
