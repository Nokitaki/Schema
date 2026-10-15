"use client";

import React, { useEffect, useRef } from "react";
import { AlertTriangle, AlertCircle, HelpCircle, X, LoaderCircle } from "lucide-react";

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "danger" | "warning";
  icon?: React.ReactNode;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "primary",
  icon,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    confirmBtnRef.current?.focus();
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  const defaultIcon =
    icon ||
    (variant === "danger" ? (
      <AlertTriangle size={20} />
    ) : variant === "warning" ? (
      <AlertCircle size={20} />
    ) : (
      <HelpCircle size={20} />
    ));

  const badgeBg =
    variant === "danger"
      ? "rgba(239, 68, 68, 0.12)"
      : variant === "warning"
      ? "rgba(245, 158, 11, 0.12)"
      : "var(--accent-subtle, rgba(37, 99, 235, 0.1))";

  const badgeColor =
    variant === "danger"
      ? "#dc2626"
      : variant === "warning"
      ? "#d97706"
      : "var(--accent, #2563eb)";

  const confirmBg =
    variant === "danger"
      ? "#dc2626"
      : variant === "warning"
      ? "#d97706"
      : "var(--accent, #2563eb)";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0, 0, 0, 0.45)",
        backdropFilter: "blur(3px)",
        zIndex: 1200,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        style={{
          background: "var(--surface, #ffffff)",
          border: "1px solid var(--border, #e2e8f0)",
          borderRadius: "12px",
          padding: "22px 24px",
          width: "100%",
          maxWidth: "400px",
          boxShadow: "0 20px 40px rgba(0, 0, 0, 0.15)",
          position: "relative",
          display: "flex",
          flexDirection: "column",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          style={{
            position: "absolute",
            top: "14px",
            right: "14px",
            background: "none",
            border: "none",
            color: "var(--muted, #64748b)",
            cursor: "pointer",
            padding: "4px",
            borderRadius: "4px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          aria-label="Close dialog"
        >
          <X size={16} />
        </button>

        {/* Header with Icon */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
          <div
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              background: badgeBg,
              color: badgeColor,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            {defaultIcon}
          </div>
          <h3
            id="confirm-dialog-title"
            style={{
              fontSize: "16px",
              fontWeight: 600,
              color: "var(--text, #0f172a)",
              margin: 0,
              lineHeight: 1.3,
            }}
          >
            {title}
          </h3>
        </div>

        {/* Message */}
        <div
          style={{
            fontSize: "13px",
            color: "var(--muted, #64748b)",
            lineHeight: 1.5,
            margin: "8px 0 20px 0",
            paddingLeft: "48px",
          }}
        >
          {message}
        </div>

        {/* Actions */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            style={{
              background: "var(--surface-subtle, #f8fafc)",
              border: "1px solid var(--border, #cbd5e1)",
              color: "var(--text, #334155)",
              padding: "7px 14px",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: 500,
              cursor: "pointer",
              transition: "all 120ms ease",
            }}
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            onClick={onConfirm}
            disabled={loading}
            style={{
              background: confirmBg,
              border: "none",
              color: "#ffffff",
              padding: "7px 16px",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              transition: "opacity 120ms ease",
              boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
            }}
          >
            {loading && <LoaderCircle size={14} className="spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
