"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { ArrowDownToLine, Check, ChevronRight, CircleHelp, Code2, Eye, EyeOff, FileCode2, FolderOpen, GitBranch, LayoutGrid, LoaderCircle, PanelLeftClose, PanelLeftOpen, Play, SlidersHorizontal, Table2, Upload, X } from "lucide-react";
import { Diagram, motionDuration, type DiagramInstance } from "./diagram";
import { DetailsCard } from "./details-card";
import { Explorer } from "./explorer";
import { SettingsDialog } from "./settings-dialog";
import { layoutSchema } from "@/lib/layout";
import { SAMPLE_NAME, SAMPLE_SOURCE } from "@/lib/sample";
import { decodeWorkspace, INITIAL_WORKSPACE, STORAGE_KEY, type SavedWorkspace } from "@/lib/storage";
import { MAX_SOURCE_BYTES, TABLE_WIDTH, tableHeight, type DiagramSchema, type ParseError, type ParseResult, type Positions, type ViewerSettings } from "@/lib/schema";
import { updateTableHeaderColor } from "@/lib/parse-dbml";

const SourceEditor = dynamic(() => import("./source-editor"), { ssr: false, loading: () => <div className="source-panel panel-loading">Loading editor…</div> });
const EMPTY_SCHEMA: DiagramSchema = { tables: [], relations: [] };

export function Workspace() {
  const [document, setDocument] = useState<SavedWorkspace>(INITIAL_WORKSPACE);
  const [schema, setSchema] = useState<DiagramSchema>(EMPTY_SCHEMA);
  const [busy, setBusy] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<ParseError | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [showExplorer, setShowExplorer] = useState(true);
  const [mobileExplorer, setMobileExplorer] = useState(false);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [selectedField, setSelectedField] = useState<string | null>(null);
  const [selectedRelation, setSelectedRelation] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(true);
  const [detailsPosition, setDetailsPosition] = useState<{ x: number; y: number } | null>(null);
  const [status, setStatus] = useState("Opening your workspace…");
  const [draggingFile, setDraggingFile] = useState(false);
  const diagram = useRef<DiagramInstance | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const helpDialog = useRef<HTMLDialogElement>(null);
  const abortRequest = useRef<AbortController | null>(null);
  const latestDocument = useRef(document);
  const dragDepth = useRef(0);
  const dirty = document.source !== document.appliedSource;

  const fitDiagram = useCallback(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => void diagram.current?.fitView({ padding: 0.18, maxZoom: 1, duration: motionDuration() })));
  }, []);

  const applySource = useCallback(async (source: string, options: { name?: string; positions?: Positions; settings?: ViewerSettings; fit?: boolean } = {}) => {
    abortRequest.current?.abort();
    const controller = new AbortController();
    abortRequest.current = controller;
    setBusy(true);
    setError(null);
    try {
      if (new TextEncoder().encode(source).byteLength > MAX_SOURCE_BYTES) throw new Error("Please use a DBML file smaller than 2 MB.");
      const response = await fetch("/api/parse", { method: "POST", body: source, headers: { "Content-Type": "text/plain;charset=UTF-8" }, signal: controller.signal });
      const result = await response.json() as ParseResult;
      if (controller.signal.aborted) return;
      if ("error" in result) {
        setError(result.error); setShowEditor(true); setStatus("Check the DBML error in the editor."); return;
      }
      if (!response.ok) throw new Error("The parser is unavailable. Please try again.");
      const settings = options.settings ?? latestDocument.current.settings;
      const layout = layoutSchema(result.schema, settings.showNotes);
      const existing = options.positions ?? latestDocument.current.positions;
      const positions = Object.fromEntries(result.schema.tables.map((table) => [table.id, existing[table.id] ?? layout[table.id]]));
      setSchema(result.schema);
      setDocument((current) => ({ ...current, appliedSource: source, positions, ...(options.name ? { name: options.name } : {}) }));
      setSelectedTable(null); setSelectedField(null); setSelectedRelation(null);
      setStatus(`${result.schema.tables.length} tables and ${result.schema.relations.length} links. Ready to explore.`);
      if (options.fit) fitDiagram();
    } catch (caught) {
      if (!controller.signal.aborted) {
        const message = caught instanceof Error ? caught.message : "Couldn’t read the DBML. Please try again.";
        setError({ message }); setShowEditor(true); setStatus("Couldn’t update the diagram.");
      }
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }, [fitDiagram]);

  useEffect(() => {
    let cancelled = false;
    async function openWorkspace() {
      // Defer initialization until the client is mounted, keeping the server render deterministic.
      await Promise.resolve();
      if (cancelled) return;
      let saved = INITIAL_WORKSPACE;
      try { saved = decodeWorkspace(localStorage.getItem(STORAGE_KEY)); }
      catch { setStorageWarning(true); }
      latestDocument.current = saved;
      setDocument(saved);
      setShowEditor(saved.source !== saved.appliedSource);
      await applySource(saved.appliedSource, { positions: saved.positions, settings: saved.settings, fit: true });
      if (!cancelled) setReady(true);
    }
    void openWorkspace();
    return () => { cancelled = true; abortRequest.current?.abort(); };
  }, [applySource]);

  useEffect(() => {
    latestDocument.current = document;
    if (!ready) return;
    const save = () => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(latestDocument.current)); }
      catch { setStorageWarning(true); }
    };
    const timer = setTimeout(save, 450);
    const onVisibility = () => { if (window.document.visibilityState === "hidden") save(); };
    window.addEventListener("pagehide", save);
    window.document.addEventListener("visibilitychange", onVisibility);
    return () => { clearTimeout(timer); window.removeEventListener("pagehide", save); window.document.removeEventListener("visibilitychange", onVisibility); };
  }, [document, ready]);

  const inspect = useCallback((tableId: string, fieldName?: string) => {
    setSelectedTable(tableId); setSelectedField(fieldName ?? null); setSelectedRelation(null);
  }, []);
  const navigate = useCallback((tableId: string) => {
    const node = diagram.current?.getNode(tableId);
    if (!node) return;
    setSelectedTable(tableId); setSelectedField(null); setSelectedRelation(null); setMobileExplorer(false);
    const height = node.measured?.height ?? tableHeight(node.data.table, latestDocument.current.settings.showNotes);
    void diagram.current?.setCenter(node.position.x + TABLE_WIDTH / 2, node.position.y + height / 2, { zoom: latestDocument.current.settings.jumpZoom / 100, duration: motionDuration() });
    setStatus(`Centered ${node.data.table.name} at ${latestDocument.current.settings.jumpZoom}% zoom.`);
  }, []);
  const selectRelation = useCallback((id: string) => { setSelectedRelation(id); setSelectedTable(null); setSelectedField(null); }, []);
  const clearSelection = useCallback(() => { setSelectedTable(null); setSelectedField(null); setSelectedRelation(null); }, []);
  const toggleDetails = useCallback(() => {
    setShowDetails((current) => {
      const next = !current;
      if (next && !selectedTable && !selectedRelation && schema.tables.length > 0) {
        setSelectedTable(schema.tables[0].id);
      }
      return next;
    });
  }, [selectedTable, selectedRelation, schema.tables]);
  const changePositions = useCallback((positions: Positions) => setDocument((current) => ({ ...current, positions })), []);
  const changeSettings = useCallback((settings: ViewerSettings) => setDocument((current) => ({ ...current, settings })), []);
  const changeTableColor = useCallback((tableId: string, newColor: string) => {
    const table = schema.tables.find((t) => t.id === tableId);
    if (!table) return;
    setSchema((current) => ({
      ...current,
      tables: current.tables.map((t) => (t.id === tableId ? { ...t, color: newColor.toLowerCase() } : t)),
    }));
    setDocument((current) => {
      const nextSource = updateTableHeaderColor(current.source, table.name, newColor);
      const nextApplied = updateTableHeaderColor(current.appliedSource, table.name, newColor);
      return { ...current, source: nextSource, appliedSource: nextApplied };
    });
    setStatus(`Updated ${table.name} header color to ${newColor.toUpperCase()}.`);
  }, [schema.tables]);
  const initializeDiagram = useCallback((instance: DiagramInstance) => { diagram.current = instance; }, []);

  async function importFile(file?: File) {
    if (!file) return;
    if (!/\.dbml$/i.test(file.name)) { setStatus("Choose a file with the .dbml extension."); return; }
    if (file.size > MAX_SOURCE_BYTES) { setStatus("Please choose a DBML file smaller than 2 MB."); return; }
    if (dirty && !window.confirm("Replace your unapplied DBML changes with this file?")) return;
    try {
      const source = await file.text();
      setDocument((current) => ({ ...current, source, name: file.name }));
      await applySource(source, { name: file.name, positions: {}, fit: true });
    } catch { setStatus("Couldn’t open that file. Please try again."); }
  }

  function downloadSource() {
    const url = URL.createObjectURL(new Blob([document.source], { type: "text/plain;charset=utf-8" }));
    const link = window.document.createElement("a");
    link.href = url; link.download = document.name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Downloaded ${document.name}${dirty ? " with your unapplied edits" : ""}.`);
  }

  function loadExample() {
    if (document.source !== SAMPLE_SOURCE && !window.confirm("Replace this workspace with the example? Download your DBML first if you want to keep it.")) return;
    setDocument((current) => ({ ...current, source: SAMPLE_SOURCE, name: SAMPLE_NAME }));
    void applySource(SAMPLE_SOURCE, { name: SAMPLE_NAME, positions: {}, fit: true });
    helpDialog.current?.close();
  }

  return <div className="workspace" onDragEnter={(event) => { if (!event.dataTransfer.types.includes("Files")) return; event.preventDefault(); dragDepth.current++; setDraggingFile(true); }} onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }} onDragLeave={(event) => { event.preventDefault(); dragDepth.current--; if (dragDepth.current <= 0) setDraggingFile(false); }} onDrop={(event) => { event.preventDefault(); dragDepth.current = 0; setDraggingFile(false); void importFile(event.dataTransfer.files[0]); }}>
    <a className="skip-link" href="#diagram-workspace">Skip to diagram</a>
    <header className="app-header">
      <div className="brand"><span className="brand-mark"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.5" y="2" width="7" height="8" rx="1.5" /><rect x="14.5" y="14" width="7" height="8" rx="1.5" /><path d="M6 10v8h8.5M9.5 6H18v8" /></svg></span><span>schema<span className="brand-period">.</span></span><span className="beta-badge">LOCAL</span></div>
      <div className="header-breadcrumb"><span>Workspace</span><ChevronRight size={13} /><strong>{document.name.replace(/\.dbml$/i, "")}</strong></div>
      <div className="header-actions"><span className="local-status"><span className="status-dot" />{storageWarning ? "Storage unavailable" : "Saved in browser"}</span><button className="icon-button" onClick={() => helpDialog.current?.showModal()} aria-label="Help and examples" title="Help and examples"><CircleHelp size={19} /></button><button className="icon-button" onClick={() => settingsDialog.current?.showModal()} aria-label="Viewer settings" title="Viewer settings"><SlidersHorizontal size={18} /></button></div>
    </header>

    <main className={`workspace-body ${showExplorer ? "" : "explorer-hidden"} ${showEditor ? "editor-open" : ""} ${mobileExplorer ? "mobile-explorer-open" : ""}`}>
      {showExplorer && <Explorer schema={schema} selectedTable={selectedTable} selectedField={selectedField} selectedRelation={selectedRelation} onNavigate={navigate} onInspect={inspect} onRelationSelect={selectRelation} onClear={clearSelection} onClose={() => setMobileExplorer(false)} />}
      <section className="main-panel" id="diagram-workspace" tabIndex={-1}>
        <div className="workspace-titlebar"><div><div className="eyebrow">YOUR DATABASE, CONNECTED</div><h1>{document.name.replace(/\.dbml$/i, "").replace(/[_-]/g, " ")}<span className="file-type">.dbml</span></h1><p>Every table has a place. Every connection tells a story.</p></div><div className="document-actions"><button className="button secondary" onClick={downloadSource}><ArrowDownToLine size={15} /><span className="button-label">Export</span></button><button className="button primary" onClick={() => fileInput.current?.click()} disabled={busy}><Upload size={15} /><span className="button-label">Import DBML</span></button></div></div>
        <div className="diagram-shell">
          <div className="diagram-toolbar"><div className="toolbar-left"><button className="icon-button explorer-toggle" onClick={() => { if (window.innerWidth <= 700) { setShowExplorer(true); setMobileExplorer(!mobileExplorer); } else setShowExplorer(!showExplorer); }} aria-label={showExplorer ? "Toggle explorer" : "Show explorer"} title="Toggle explorer">{showExplorer ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}</button><span className="toolbar-separator" /><span className="diagram-tab"><GitBranch size={15} />Diagram</span><span className="diagram-counts"><span>{schema.tables.length} tables</span><span className="count-dot">·</span><span>{schema.relations.length} links</span></span></div><div className="toolbar-right"><button className={`button small ${showDetails ? "details-toggle active" : "ghost"}`} onClick={toggleDetails} aria-pressed={showDetails} title={showDetails ? "Table & field details enabled (click to disable)" : "Table & field details disabled (click to enable)"}>{showDetails ? <Eye size={15} /> : <EyeOff size={15} />}<span className="toolbar-button-label">Details</span></button><button className="button ghost small" onClick={() => { setDocument((current) => ({ ...current, positions: layoutSchema(schema, current.settings.showNotes) })); fitDiagram(); setStatus("Tables arranged automatically."); }} disabled={busy || !schema.tables.length} title="Arrange tables automatically"><LayoutGrid size={15} /><span className="toolbar-button-label">Auto layout</span></button><button className={`button small ${showEditor ? "editor-toggle active" : "ghost"}`} onClick={() => setShowEditor(!showEditor)} aria-pressed={showEditor}><Code2 size={16} /><span className="toolbar-button-label">DBML editor</span>{dirty && <i className="unsaved-dot" />}</button></div></div>
          <div className="canvas-and-editor">
            {showEditor && <SourceEditor source={document.source} name={document.name} dirty={dirty} busy={busy} error={error} onChange={(source) => setDocument((current) => ({ ...current, source }))} onApply={() => void applySource(document.source, { fit: schema.tables.length === 0 })} onClose={() => setShowEditor(false)} />}
            <div className="diagram-canvas">
              <ReactFlowProvider><Diagram schema={schema} positions={document.positions} settings={document.settings} selectedTable={selectedTable} selectedRelation={selectedRelation} onPositionsChange={changePositions} onInspect={inspect} onRelationSelect={selectRelation} onNavigate={navigate} onInit={initializeDiagram} onClearSelection={clearSelection} onSettingsChange={changeSettings} /></ReactFlowProvider>
              {busy && <div className="canvas-loading"><LoaderCircle size={19} className="spin" />{ready ? "Reading your DBML…" : "Opening your workspace…"}</div>}
              <div className="canvas-caption"><span className="canvas-caption-mark"><GitBranch size={13} /></span><span>ROOM TO EXPLORE</span></div>
              {!selectedTable && !selectedRelation && <div className="canvas-legend"><span><KeyRoundIcon /> Primary key</span><span><span className="legend-required">*</span> Required</span></div>}
              {showDetails && (selectedTable || selectedRelation) && <DetailsCard schema={schema} selectedTable={selectedTable} selectedField={selectedField} selectedRelation={selectedRelation} position={detailsPosition} onPositionChange={setDetailsPosition} onNavigate={navigate} onInspect={inspect} onClear={clearSelection} onTableColorChange={changeTableColor} />}
            </div>
          </div>
          <div className="diagram-bottom"><span><span className="status-dot" />{dirty ? "Diagram shows last applied DBML" : "All connections in view"}</span><span className="interaction-hint">Drag canvas to pan<span>·</span>Scroll to zoom<span>·</span>Hover a link to follow it</span></div>
        </div>
        <footer className="workspace-footer"><span className="status-message" role="status" aria-live="polite">{storageWarning ? "Browser storage is unavailable. Export your DBML to keep your work." : status}</span><span className="version-label">SCHEMA / 0.1</span></footer>
      </section>
    </main>
    <input ref={fileInput} type="file" accept=".dbml" hidden aria-label="Import DBML file" onChange={(event) => { void importFile(event.target.files?.[0]); event.currentTarget.value = ""; }} />
    <SettingsDialog dialogRef={settingsDialog} settings={document.settings} onChange={changeSettings} />
    <dialog ref={helpDialog} className="settings-dialog" aria-labelledby="help-title"><div className="dialog-content"><div className="dialog-heading"><span className="dialog-icon"><FolderOpen size={21} /></span><form method="dialog"><button className="icon-button" aria-label="Close help"><X size={20} /></button></form></div><h2 id="help-title">Find your way around.</h2><p className="dialog-description">Your DBML, with room to explore.</p><div className="help-steps"><p><Upload size={17} /><span><strong>Bring your schema</strong>Import or drop a .dbml file, up to 2 MB. Use the editor to make changes, then press Apply.</span></p><p><Table2 size={17} /><span><strong>Get the whole picture</strong>Drag table headers to arrange them. Scroll to zoom, or use the canvas controls. Focus a table and use arrow keys to move it.</span></p><p><Play size={17} /><span><strong>Follow the connections</strong>Hover a line to reveal play controls. Choose either table to jump there. Set visibility and destination zoom independently in Settings.</span></p><p><Check size={17} /><span><strong>Keep your work</strong>Source, layout, and settings stay in this browser. Parsing runs on this Next.js server without saving your file. Export downloads your current source, including unapplied edits.</span></p></div><div className="dialog-footer"><button className="button secondary" onClick={loadExample}><FileCode2 size={15} />Load example</button><form method="dialog"><button className="button primary">Got it</button></form></div></div></dialog>
    {draggingFile && <div className="drop-overlay"><div><Upload size={36} /><h2>Drop your DBML here.</h2><p>A fresh perspective on your database.</p></div></div>}
  </div>;
}

function KeyRoundIcon() { return <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="5" cy="5" r="3" /><path d="m7.5 7.5 6 6m-2-2 2-2m-4 0 2-2" /></svg>; }
