"use client";

import { type RefObject } from "react";
import { ArrowUpRight, Eye, SlidersHorizontal, X, Layers, Unlink } from "lucide-react";
import type { ViewerSettings } from "@/lib/schema";

export function SettingsDialog({ dialogRef, settings, onChange }: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  settings: ViewerSettings;
  onChange: (settings: ViewerSettings) => void;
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
      <label className="toggle-setting"><span><strong>Hide unlinked tables</strong><small>Hide tables that have no connecting relationships.</small></span><input type="checkbox" checked={settings.hideUnlinked ?? false} onChange={(event) => onChange({ ...settings, hideUnlinked: event.target.checked })} /></label>
      <div className="dialog-footer"><span>Saved in this browser</span><form method="dialog"><button className="button primary">Done</button></form></div>
    </div>
  </dialog>;
}
