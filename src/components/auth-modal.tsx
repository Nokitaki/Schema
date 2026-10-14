"use client";

import { useState, useEffect, useRef } from "react";
import {
  X,
  Lock,
  User,
  Mail,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  AlertCircle,
  LoaderCircle,
  Sparkles,
} from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: any) => void;
  initialPrompt?: string;
  forceAuth?: boolean;
}

export function AuthModal({ isOpen, onClose, onSuccess, initialPrompt, forceAuth = false }: AuthModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<"signin" | "register">("signin");

  // Form states
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Register form states
  const [name, setName] = useState("");
  const [registerUsername, setRegisterUsername] = useState("");
  const [email, setEmail] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msPrompt, setMsPrompt] = useState<string | null>(null);

  // Synchronize native HTML dialog with isOpen prop
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      setError(null);
      setMsPrompt(null);
    } else {
      if (dialog.open) {
        dialog.close();
      }
      setUsername("");
      setPassword("");
      setError(null);
      setMsPrompt(null);
    }
  }, [isOpen]);

  async function handleLogin(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!username.trim() || !password) {
      setError("Please enter both username and password.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error || "Sign in failed. Check your credentials.");
        return;
      }

      onSuccess(data.user);
      onClose();
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setLoading(false);
    }
  }


  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !registerUsername.trim() || !registerPassword) {
      setError("Please fill in all required fields.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          username: registerUsername.trim(),
          email: email.trim() || undefined,
          password: registerPassword,
        }),
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error || "Account creation failed.");
        return;
      }

      onSuccess(data.user);
      onClose();
    } catch {
      setError("Network error while creating account.");
    } finally {
      setLoading(false);
    }
  }

  async function handleMicrosoftLogin() {
    setLoading(true);
    setError(null);
    setMsPrompt(null);

    try {
      const checkRes = await fetch("/api/auth/microsoft");
      const checkData = await checkRes.json();

      if (checkData.configured && checkData.authUrl) {
        window.location.href = checkData.authUrl;
        return;
      }

      // If Azure AD is not configured yet in environment, offer the simulated SSO test
      setMsPrompt("Microsoft Azure AD credentials are not set in .env.local yet. Would you like to simulate a sign-in with a Microsoft enterprise work account?");
    } catch {
      setError("Could not reach Microsoft authentication service.");
    } finally {
      setLoading(false);
    }
  }

  async function simulateMicrosoftSSO() {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/microsoft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Microsoft Work Account",
          email: "alex.wilson@contoso.onmicrosoft.com",
        }),
      });
      const data = await res.json();
      if (data.user) {
        onSuccess(data.user);
        onClose();
      } else {
        setError(data.error || "Simulated sign-in failed.");
      }
    } catch {
      setError("Simulated sign-in failed.");
    } finally {
      setLoading(false);
    }
  }

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog auth-modal"
      style={{
        maxWidth: "460px",
        width: "100%",
        borderRadius: "14px",
        border: "1px solid var(--border)",
        background: "var(--surface)",
        padding: 0,
        boxShadow: "0 20px 48px rgba(18, 38, 28, 0.22), 0 4px 12px rgba(0, 0, 0, 0.08)",
        overflow: "hidden",
      }}
      onClick={(e) => {
        if (!forceAuth && e.target === dialogRef.current) onClose();
      }}
      onKeyDown={(e) => {
        if (forceAuth && e.key === "Escape") e.preventDefault();
      }}
    >
      <div style={{ padding: "26px 28px 24px" }}>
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
                background: "var(--accent)",
                color: "white",
              }}
            >
              <LogIn size={18} />
            </span>
            <div>
              <h2 style={{ fontSize: "18px", fontWeight: 700, color: "var(--text)", margin: 0, letterSpacing: "-0.4px" }}>
                {tab === "signin" ? "Sign in to schema." : "Create your account"}
              </h2>
              <p style={{ fontSize: "12px", color: "var(--muted)", margin: "2px 0 0" }}>
                {initialPrompt || (tab === "signin" ? "Sign in to access your schema database and diagrams." : "Join the collaborative schema workspace.")}
              </p>
            </div>
          </div>
          {!forceAuth && (
            <button
              type="button"
              className="icon-button"
              onClick={onClose}
              aria-label="Close dialog"
              style={{ marginTop: "-4px", marginRight: "-6px" }}
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Tab switcher */}
        <div
          style={{
            display: "flex",
            background: "var(--surface-subtle)",
            borderRadius: "8px",
            padding: "3px",
            marginBottom: "20px",
            border: "1px solid var(--border)",
          }}
        >
          <button
            type="button"
            onClick={() => { setTab("signin"); setError(null); }}
            style={{
              flex: 1,
              padding: "7px 12px",
              border: "none",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: tab === "signin" ? 600 : 500,
              color: tab === "signin" ? "var(--text)" : "var(--muted)",
              background: tab === "signin" ? "var(--surface)" : "transparent",
              boxShadow: tab === "signin" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
              cursor: "pointer",
              transition: "all 140ms ease",
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setTab("register"); setError(null); }}
            style={{
              flex: 1,
              padding: "7px 12px",
              border: "none",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: tab === "register" ? 600 : 500,
              color: tab === "register" ? "var(--text)" : "var(--muted)",
              background: tab === "register" ? "var(--surface)" : "transparent",
              boxShadow: tab === "register" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
              cursor: "pointer",
              transition: "all 140ms ease",
            }}
          >
            Register
          </button>
        </div>

        {/* Error notification */}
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

        {/* Microsoft SSO Prompt (When simulated or pending credentials) */}
        {msPrompt && (
          <div
            style={{
              padding: "12px 14px",
              borderRadius: "8px",
              background: "#eff6ff",
              border: "1px solid #bfdbfe",
              fontSize: "12px",
              color: "#1e40af",
              marginBottom: "16px",
              lineHeight: 1.5,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 600, marginBottom: "4px" }}>
              <Sparkles size={14} /> Microsoft SSO Ready
            </div>
            <p style={{ margin: "0 0 8px 0" }}>{msPrompt}</p>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                onClick={simulateMicrosoftSSO}
                disabled={loading}
                style={{
                  background: "#2563eb",
                  color: "white",
                  border: "none",
                  borderRadius: "5px",
                  padding: "5px 10px",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Simulate Microsoft Sign In
              </button>
              <button
                type="button"
                onClick={() => setMsPrompt(null)}
                style={{
                  background: "transparent",
                  border: "1px solid #93c5fd",
                  borderRadius: "5px",
                  padding: "5px 10px",
                  fontSize: "11px",
                  color: "#1e40af",
                  cursor: "pointer",
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Microsoft SSO Button */}
        <button
          type="button"
          onClick={handleMicrosoftLogin}
          disabled={loading}
          style={{
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
            padding: "10px 16px",
            borderRadius: "7px",
            border: "1px solid #3c3c3c",
            background: "#2f2f2f",
            color: "#ffffff",
            fontSize: "13px",
            fontWeight: 600,
            cursor: "pointer",
            transition: "all 150ms ease",
            marginBottom: "16px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.12)",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "#222222")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "#2f2f2f")}
        >
          {/* Microsoft 4-square official logo SVG */}
          <svg width="18" height="18" viewBox="0 0 21 21" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="1" y="1" width="9" height="9" fill="#f25022" />
            <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
            <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
            <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
          </svg>
          <span>Sign in with Microsoft</span>
        </button>

        {/* Divider */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            margin: "16px 0",
            color: "var(--muted)",
            fontSize: "11px",
          }}
        >
          <div style={{ flex: 1, height: "1px", background: "var(--border)" }} />
          <span style={{ padding: "0 12px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
            or with credentials
          </span>
          <div style={{ flex: 1, height: "1px", background: "var(--border)" }} />
        </div>

        {/* Form Body */}
        {tab === "signin" ? (
          <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "var(--text)",
                  marginBottom: "5px",
                }}
              >
                Username or Email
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
                <User size={15} style={{ color: "var(--muted)", marginRight: "8px" }} />
                <input
                  type="text"
                  placeholder="e.g. username or email"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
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
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "var(--text)", marginBottom: "5px" }}>
                Password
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
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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
                  onClick={() => setShowPassword(!showPassword)}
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
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="button primary"
              disabled={loading}
              style={{
                width: "100%",
                padding: "10px",
                fontSize: "13px",
                fontWeight: 600,
                marginTop: "4px",
              }}
            >
              {loading ? (
                <>
                  <LoaderCircle size={15} className="spin" />
                  <span>Signing in…</span>
                </>
              ) : (
                <>
                  <LogIn size={15} />
                  <span>Sign In</span>
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "var(--text)", marginBottom: "5px" }}>
                Full Name
              </label>
              <div style={{ display: "flex", alignItems: "center", border: "1px solid var(--border)", borderRadius: "6px", padding: "0 10px" }}>
                <User size={15} style={{ color: "var(--muted)", marginRight: "8px" }} />
                <input
                  type="text"
                  placeholder="e.g. Jane Doe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  style={{ width: "100%", border: "none", outline: "none", padding: "9px 0", fontSize: "13px", background: "transparent" }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "var(--text)", marginBottom: "5px" }}>
                Username
              </label>
              <div style={{ display: "flex", alignItems: "center", border: "1px solid var(--border)", borderRadius: "6px", padding: "0 10px" }}>
                <span style={{ color: "var(--muted)", marginRight: "4px", fontSize: "13px" }}>@</span>
                <input
                  type="text"
                  placeholder="e.g. janedoe"
                  value={registerUsername}
                  onChange={(e) => setRegisterUsername(e.target.value)}
                  required
                  style={{ width: "100%", border: "none", outline: "none", padding: "9px 0", fontSize: "13px", background: "transparent" }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "var(--text)", marginBottom: "5px" }}>
                Email (optional)
              </label>
              <div style={{ display: "flex", alignItems: "center", border: "1px solid var(--border)", borderRadius: "6px", padding: "0 10px" }}>
                <Mail size={15} style={{ color: "var(--muted)", marginRight: "8px" }} />
                <input
                  type="email"
                  placeholder="jane@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ width: "100%", border: "none", outline: "none", padding: "9px 0", fontSize: "13px", background: "transparent" }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "var(--text)", marginBottom: "5px" }}>
                Password
              </label>
              <div style={{ display: "flex", alignItems: "center", border: "1px solid var(--border)", borderRadius: "6px", padding: "0 10px" }}>
                <Lock size={15} style={{ color: "var(--muted)", marginRight: "8px" }} />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Min 6 characters"
                  value={registerPassword}
                  onChange={(e) => setRegisterPassword(e.target.value)}
                  required
                  style={{ width: "100%", border: "none", outline: "none", padding: "9px 0", fontSize: "13px", background: "transparent" }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ background: "none", border: "none", padding: 0, color: "var(--muted)", cursor: "pointer" }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="button primary"
              disabled={loading}
              style={{ width: "100%", padding: "10px", fontSize: "13px", fontWeight: 600, marginTop: "4px" }}
            >
              {loading ? (
                <>
                  <LoaderCircle size={15} className="spin" />
                  <span>Creating account…</span>
                </>
              ) : (
                <>
                  <UserPlus size={15} />
                  <span>Create Account</span>
                </>
              )}
            </button>
          </form>
        )}

      </div>
    </dialog>
  );
}
