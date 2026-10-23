"use client";

import { type RefObject } from "react";
import { ArrowUpRight, Eye, SlidersHorizontal, X, Layers, Unlink, RotateCcw } from "lucide-react";
import { TABLE_WIDTH, type ViewerSettings } from "@/lib/schema";

export function SettingsDialog({
  dialogRef,
  settings,
  onChange,
  currentUser,
  onResetPreferences,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  settings: ViewerSettings;
  onChange: (settings: ViewerSettings) => void;
  currentUser?: { name: string; username: string } | null;
  onResetPreferences?: () => void;
}) {
  return <dialog ref={dialogRef} className="settings-dialog" aria-labelledby="settings-title" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="dialog-content">
      <div className="dialog-heading"><span className="dialog-icon"><SlidersHorizontal size={21} /></span><form method="dialog"><button className="icon-button" aria-label="Close settings"><X size={20} /></button></form></div>
      <h2 id="settings-title">Make room for your workflow.</h2>
      <p className="dialog-description">A few small controls for a clearer diagram.</p>
      <div className="setting-block">
        <label htmlFor="visibility-zoom"><span><Eye size={16} /> Show play controls at</span><strong>{settings.visibilityZoom}%</strong></label>
        <input id="visibility-zoom" type="range" min="15" max="200" step="5" value={settings.visibilityZoom} onChange={(event) => onChange({ ...settings, visibilityZoom: Number(event.target.value) })} />
        <p>Hover or select a link at this zoom level or higher to see its play buttons.</p>
      </div>
      <div className="setting-block">
        <label htmlFor="jump-zoom"><span><ArrowUpRight size={16} /> Jump to table at</span><strong>{settings.jumpZoom}%</strong></label>
        <input id="jump-zoom" type="range" min="15" max="200" step="5" value={settings.jumpZoom} onChange={(event) => onChange({ ...settings, jumpZoom: Number(event.target.value) })} />
        <p>The canvas centers the connected table at this zoom when you press play.</p>
      </div>
      <div className="setting-block">
        <label><span><Layers size={16} /> Table view display</span></label>
        <div className="notation-toggle-group">
          <button
            type="button"
            className={`notation-toggle-btn ${(settings.tableDisplayMode ?? "all") === "all" ? "active" : ""}`}
            onClick={() => onChange({ ...settings, tableDisplayMode: "all" })}
          >
            All fields
          </button>
          <button
            type="button"
            className={`notation-toggle-btn ${settings.tableDisplayMode === "keys" ? "active" : ""}`}
            onClick={() => onChange({ ...settings, tableDisplayMode: "keys" })}
          >
            Key(s) only
          </button>
          <button
            type="button"
            className={`notation-toggle-btn ${settings.tableDisplayMode === "headers" ? "active" : ""}`}
            onClick={() => onChange({ ...settings, tableDisplayMode: "headers" })}
          >
            Headers only
          </button>
        </div>
        <p>Choose whether table cards show all columns, primary & foreign keys only, or collapsed headers.</p>
      </div>
      <div className="setting-block">
        <label><span><SlidersHorizontal size={16} /> Relationship line notation</span></label>
        <div className="notation-toggle-group">
          <button
            type="button"
            className={`notation-toggle-btn ${settings.relationshipNotation !== "numeric" ? "active" : ""}`}
            onClick={() => onChange({ ...settings, relationshipNotation: "crowsfoot" })}
          >
            Crow’s Foot (ERD symbols)
          </button>
          <button
            type="button"
            className={`notation-toggle-btn ${settings.relationshipNotation === "numeric" ? "active" : ""}`}
            onClick={() => onChange({ ...settings, relationshipNotation: "numeric" })}
          >
            Classic (1, *)
          </button>
        </div>
        <p>Display Crow’s Foot notation (Mandatory/Optional One & Many) or numeric cardinalities on lines.</p>
      </div>
      <label className="toggle-setting"><span><strong>Table note previews</strong><small>Show a short note under each table.</small></span><input type="checkbox" checked={settings.showNotes} onChange={(event) => onChange({ ...settings, showNotes: event.target.checked })} /></label>
      <label className="toggle-setting"><span><strong>Diagram overview</strong><small>Keep the minimap in the corner.</small></span><input type="checkbox" checked={settings.showMinimap} onChange={(event) => onChange({ ...settings, showMinimap: event.target.checked })} /></label>
      <label className="toggle-setting"><span><strong>Table &amp; field details</strong><small>Show the details card when inspecting a table or field.</small></span><input type="checkbox" checked={settings.showDetails ?? true} onChange={(event) => onChange({ ...settings, showDetails: event.target.checked })} /></label>
      <label className="toggle-setting"><span><strong>Remarks column in tables</strong><small>Display remarks and field notes directly as a column in table diagrams.</small></span><input type="checkbox" checked={settings.showRemarksColumn ?? false} onChange={(event) => onChange({ ...settings, showRemarksColumn: event.target.checked })} /></label>
      {settings.showRemarksColumn && (
        <div className="segmented-setting" style={{ marginTop: "-4px", marginBottom: "8px", padding: "10px 12px", background: "#f8faf7", borderRadius: "8px", border: "1px solid #e2ece3" }}>
          <label style={{ display: "block", marginBottom: "6px" }}>
            <strong style={{ fontSize: "12px" }}>Remarks table width</strong>
            <small style={{ display: "block", color: "var(--muted)", fontSize: "11px", marginTop: "2px" }}>
              Expand table width to fit long field names and remarks comfortably ({settings.remarksTableWidth || 490}px).
            </small>
          </label>
          <div className="segmented-toggle" role="group" aria-label="Remarks table width presets">
            <button
              type="button"
              className={`notation-toggle-btn ${(settings.remarksTableWidth || 490) === 490 ? "active" : ""}`}
              onClick={() => onChange({ ...settings, remarksTableWidth: 490, remarksColumnWidth: 490 - TABLE_WIDTH })}
            >
              Standard (490px)
            </button>
            <button
              type="button"
              className={`notation-toggle-btn ${settings.remarksTableWidth === 590 ? "active" : ""}`}
              onClick={() => onChange({ ...settings, remarksTableWidth: 590, remarksColumnWidth: 590 - TABLE_WIDTH })}
            >
              Wide (590px)
            </button>
            <button
              type="button"
              className={`notation-toggle-btn ${settings.remarksTableWidth === 690 ? "active" : ""}`}
              onClick={() => onChange({ ...settings, remarksTableWidth: 690, remarksColumnWidth: 690 - TABLE_WIDTH })}
            >
              Extra Wide (690px)
            </button>
          </div>
        </div>
      )}
      <label className="toggle-setting"><span><strong>Hide unlinked tables</strong><small>Hide tables that have no connecting relationships.</small></span><input type="checkbox" checked={settings.hideUnlinked ?? false} onChange={(event) => onChange({ ...settings, hideUnlinked: event.target.checked })} /></label>
      <div className="dialog-footer">
        <span style={{ fontSize: "12px", color: "var(--muted)" }}>
          Saved to your profile {currentUser ? `(@${currentUser.username})` : ""}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {onResetPreferences && (
            <button
              type="button"
              className="button ghost"
              style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "5px", padding: "4px 8px" }}
              onClick={onResetPreferences}
              title="Reset all diagram viewer settings to defaults"
            >
              <RotateCcw size={12} />
              <span>Reset defaults</span>
            </button>
          )}
          <form method="dialog"><button className="button primary">Done</button></form>
        </div>
      </div>
    </div>
  </dialog>;
}
