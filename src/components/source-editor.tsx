"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import CodeMirror from "@uiw/react-codemirror";
import { StreamLanguage } from "@codemirror/language";
import { EditorView, keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import {
  ArrowDownLeft,
  Check,
  FileCode2,
  Maximize2,
  Minimize2,
  Play,
  SquareArrowOutUpRight,
  X,
} from "lucide-react";
import type { ParseError } from "@/lib/schema";

const language = StreamLanguage.define({
  startState: () => ({ blockComment: false, triple: false }),
  token(stream, state) {
    if (state.blockComment) {
      if (stream.skipTo("*/")) {
        stream.match("*/");
        state.blockComment = false;
      } else stream.skipToEnd();
      return "comment";
    }
    if (state.triple) {
      if (stream.skipTo("'''")) {
        stream.match("'''");
        state.triple = false;
      } else stream.skipToEnd();
      return "string";
    }
    if (stream.eatSpace()) return null;
    if (stream.match("//")) {
      stream.skipToEnd();
      return "comment";
    }
    if (stream.match("/*")) {
      state.blockComment = true;
      return "comment";
    }
    if (stream.match("'''")) {
      state.triple = true;
      return "string";
    }
    if (
      stream.match(/'(?:[^'\\]|\\.)*'/) ||
      stream.match(/"(?:[^"\\]|\\.)*"/) ||
      stream.match(/`[^`]*`/)
    )
      return "string";
    if (stream.match(/#[\da-fA-F]{3,6}\b/)) return "color";
    if (
      stream.match(
        /\b(Table|TableGroup|TablePartial|Enum|Ref|Project|Note|indexes|as)\b/i
      )
    )
      return "keyword";
    if (
      stream.match(
        /\b(pk|ref|note|headercolor|not null|unique|default|increment|primary key)\b/i
      )
    )
      return "attributeName";
    if (
      stream.match(
        /\b(integer|int|uuid|varchar|text|timestamp|decimal|boolean|char|date|float|bigint)\b/i
      )
    )
      return "typeName";
    if (stream.match(/\b\d+\b/)) return "number";
    stream.next();
    return null;
  },
});

const highlight = HighlightStyle.define([
  { tag: tags.keyword, color: "#8555a1" },
  { tag: tags.string, color: "#39785d" },
  { tag: tags.comment, color: "#7c8781", fontStyle: "italic" },
  { tag: tags.typeName, color: "#427e9e" },
  { tag: tags.attributeName, color: "#a46a36" },
  { tag: tags.number, color: "#a46a36" },
]);

const theme = EditorView.theme({
  "&": { fontSize: "12px", height: "100%", backgroundColor: "#fbfcfa" },
  ".cm-content": {
    fontFamily: "var(--font-mono)",
    padding: "16px 0",
    caretColor: "#236953",
  },
  ".cm-line": { padding: "0 16px 0 8px", lineHeight: "1.8" },
  ".cm-gutters": {
    backgroundColor: "#fbfcfa",
    color: "#929d95",
    border: "none",
    minWidth: "40px",
  },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "#eff4ef" },
  ".cm-scroller": { overflow: "auto" },
  "&.cm-focused": { outline: "none" },
});

const baseExtensions = [
  language,
  syntaxHighlighting(highlight),
  theme,
  EditorView.contentAttributes.of({
    "aria-label": "DBML source",
    "data-testid": "dbml-editor",
  }),
];

export interface SourceEditorProps {
  source: string;
  name: string;
  dirty: boolean;
  busy: boolean;
  error: ParseError | null;
  onChange: (value: string) => void;
  onApply: () => void;
  onClose: () => void;
  initialMode?: "docked" | "modal";
  onModeChange?: (mode: "docked" | "modal") => void;
}

export default function SourceEditor({
  source,
  name,
  dirty,
  busy,
  error,
  onChange,
  onApply,
  onClose,
  initialMode,
  onModeChange,
}: SourceEditorProps) {
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<"docked" | "modal">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("schema:editorMode");
      if (saved === "modal" || saved === "docked") return saved;
    }
    return initialMode || "docked";
  });
  const [isExpanded, setIsExpanded] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("schema:editorExpanded") === "true";
    }
    return false;
  });
  const [dockedWidth, setDockedWidth] = useState<number>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("schema:editorWidth");
      if (saved) {
        const num = parseInt(saved, 10);
        if (!isNaN(num) && num >= 280 && num <= 1200) return num;
      }
    }
    return 350;
  });
  const [isMaximized, setIsMaximized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const switchMode = useCallback(
    (newMode: "docked" | "modal") => {
      setMode(newMode);
      if (typeof window !== "undefined") {
        localStorage.setItem("schema:editorMode", newMode);
      }
      onModeChange?.(newMode);
    },
    [onModeChange]
  );

  const toggleExpand = useCallback(() => {
    setIsExpanded((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("schema:editorExpanded", String(next));
      }
      return next;
    });
  }, []);

  // Keyboard shortcut listener for Mod-Enter (Ctrl+Enter / Cmd+Enter) & Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        onApply();
      }
      if (e.key === "Escape" && mode === "modal") {
        e.preventDefault();
        switchMode("docked");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode, onApply, switchMode]);

  // Handle drag-resizing docked sidebar
  const handleResizeStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      setIsDragging(true);
      const startX = e.clientX;
      const currentEffectiveWidth = isExpanded
        ? Math.max(dockedWidth, 640)
        : (dockedWidth || 350);

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const deltaX = moveEvent.clientX - startX;
        const maxAllowed = Math.round(window.innerWidth * 0.75);
        const newWidth = Math.max(280, Math.min(maxAllowed, currentEffectiveWidth + deltaX));
        setDockedWidth(newWidth);
        if (newWidth >= 550) {
          setIsExpanded(true);
        } else if (newWidth < 450) {
          setIsExpanded(false);
        }
        if (typeof window !== "undefined") {
          localStorage.setItem("schema:editorWidth", String(newWidth));
        }
      };

      const handlePointerUp = () => {
        setIsDragging(false);
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
    },
    [dockedWidth, isExpanded]
  );

  // Mod-Enter CodeMirror extension
  const extensions = useMemo(() => {
    const modEnterKeymap = keymap.of([
      {
        key: "Mod-Enter",
        run: () => {
          onApply();
          return true;
        },
      },
    ]);
    return [...baseExtensions, modEnterKeymap];
  }, [onApply]);

  // Compute docked width
  const effectiveWidth = isExpanded ? Math.max(dockedWidth, 640) : Math.min(dockedWidth, 500);

  // 1. POP-OUT MODAL VIEW (MS Teams style)
  if (mode === "modal" && mounted) {
    const modalContent = (
      <div
        className="dbml-modal-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            switchMode("docked");
          }
        }}
      >
        <div
          className={`dbml-popout-modal ${isMaximized ? "is-maximized" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label={`DBML Editor - ${name}`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className="panel-heading dbml-modal-heading">
            <div className="modal-title-left">
              <FileCode2 size={16} />
              <div className="modal-title-group">
                <span className="modal-title-eyebrow">DBML EDITOR</span>
                <span className="modal-filename" title={name}>
                  {name}
                </span>
              </div>
              {dirty ? (
                <span className="modal-status-pill dirty" title="Unapplied changes">
                  <i className="unsaved-dot" /> Unsaved changes
                </span>
              ) : (
                <span className="modal-status-pill clean" title="All changes saved to diagram">
                  <Check size={11} /> In sync
                </span>
              )}
            </div>

            <div className="modal-actions-right">
              <button
                type="button"
                className="modal-dock-btn"
                onClick={() => switchMode("docked")}
                title="Dock back to sidebar (Escape)"
                aria-label="Dock back to sidebar"
              >
                <ArrowDownLeft size={13} />
                <span>Dock to sidebar</span>
              </button>
              <button
                type="button"
                className="icon-button"
                onClick={() => setIsMaximized((prev) => !prev)}
                title={isMaximized ? "Restore window size" : "Maximize window"}
                aria-label={isMaximized ? "Restore window size" : "Maximize window"}
              >
                {isMaximized ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
              <button
                type="button"
                className="icon-button"
                onClick={onClose}
                title="Close editor"
                aria-label="Close editor"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Modal Code Area */}
          <div className="editor-area dbml-modal-editor-area">
            <CodeMirror
              value={source}
              onChange={onChange}
              extensions={extensions}
              height="100%"
              basicSetup={{
                foldGutter: true,
                autocompletion: false,
                highlightActiveLine: true,
                lineNumbers: true,
              }}
            />
          </div>

          {/* Error Diagnostics */}
          {error && (
            <div className="parse-error" role="alert">
              <strong>
                {error.line
                  ? `Line ${error.line}${error.column ? `:${error.column}` : ""}`
                  : "Couldn’t read this DBML"}
              </strong>
              <p>{error.message}</p>
              <span>The diagram still shows your last valid schema.</span>
            </div>
          )}

          {/* Modal Footer */}
          <div className="editor-footer dbml-modal-footer">
            <div className="editor-footer-left">
              <span>
                {dirty ? (
                  "Unapplied changes"
                ) : (
                  <>
                    <Check size={13} /> In sync
                  </>
                )}
              </span>
              <span className="shortcut-hint">
                <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to apply
              </span>
            </div>
            <div className="editor-footer-right">
              <button
                type="button"
                className="button secondary small"
                onClick={() => switchMode("docked")}
              >
                <ArrowDownLeft size={13} />
                <span>Dock back</span>
              </button>
              <button
                type="button"
                className="button primary small"
                disabled={busy}
                onClick={onApply}
              >
                <Play size={13} fill="currentColor" />
                <span>{busy ? "Applying…" : "Apply changes"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );

    return createPortal(modalContent, document.body);
  }

  // 2. DOCKED SIDE PANEL VIEW (with Expand & Pop-out)
  return (
    <section
      ref={panelRef}
      className={`source-panel ${isExpanded ? "is-expanded" : ""} ${isDragging ? "is-dragging" : ""}`}
      aria-label="DBML editor"
      style={{
        width: `${effectiveWidth}px`,
        flex: `0 0 ${effectiveWidth}px`,
      }}
    >
      {/* Docked Header */}
      <div className="panel-heading">
        <span>
          <FileCode2 size={15} />
          <span className="truncate" title={name}>
            {name}
          </span>
          {dirty && <i className="unsaved-dot" title="Unapplied changes" />}
        </span>
        <div className="panel-heading-actions">
          <button
            type="button"
            className="icon-button"
            onClick={toggleExpand}
            title={
              isExpanded
                ? "Collapse to compact width"
                : "Expand editor width (wide mode)"
            }
            aria-label={isExpanded ? "Collapse editor" : "Expand editor width"}
          >
            {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => switchMode("modal")}
            title="Pop out into modal window (like MS Teams)"
            aria-label="Pop out into modal window"
          >
            <SquareArrowOutUpRight size={13} />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            title="Close editor"
            aria-label="Close editor"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Editor Code Area */}
      <div className="editor-area">
        <CodeMirror
          value={source}
          onChange={onChange}
          extensions={extensions}
          height="100%"
          basicSetup={{
            foldGutter: true,
            autocompletion: false,
            highlightActiveLine: true,
          }}
        />
      </div>

      {/* Error Diagnostics */}
      {error && (
        <div className="parse-error" role="alert">
          <strong>
            {error.line
              ? `Line ${error.line}${error.column ? `:${error.column}` : ""}`
              : "Couldn’t read this DBML"}
          </strong>
          <p>{error.message}</p>
          <span>The diagram still shows your last valid schema.</span>
        </div>
      )}

      {/* Docked Footer */}
      <div className="editor-footer">
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span>
            {dirty ? (
              "Unapplied changes"
            ) : (
              <>
                <Check size={13} /> In sync
              </>
            )}
          </span>
          <span className="shortcut-hint" style={{ fontSize: "9px" }}>
            <kbd>Ctrl</kbd>+<kbd>Enter</kbd>
          </span>
        </div>
        <button
          type="button"
          className="button primary small"
          disabled={busy}
          onClick={onApply}
        >
          <Play size={13} fill="currentColor" />
          <span>{busy ? "Applying…" : "Apply changes"}</span>
        </button>
      </div>

      {/* Draggable Resize Handle */}
      <div
        className="source-panel-resize-handle"
        onPointerDown={handleResizeStart}
        title="Drag to resize editor width (Double-click to toggle expand)"
        onDoubleClick={toggleExpand}
      />
    </section>
  );
}
