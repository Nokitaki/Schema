"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { ArrowDownToLine, Check, ChevronRight, CircleHelp, Code2, Eye, EyeOff, FileCode2, FolderOpen, GitBranch, GitPullRequest, LayoutGrid, LoaderCircle, PanelLeftClose, PanelLeftOpen, Play, SlidersHorizontal, Table2, Upload, X, Pencil, Lock, Unlock, Pin, PinOff, Link2, Unlink, Layers, KeyRound } from "lucide-react";
import { Diagram, motionDuration, type DiagramInstance } from "./diagram";
import { DetailsCard } from "./details-card";
import { Explorer } from "./explorer";
import { SettingsDialog } from "./settings-dialog";
import { TopNav } from "./top-nav";
import { Dashboard } from "./dashboard";
import { CreatePRDialog } from "./create-pr-dialog";
import { SchemaSearch } from "./schema-search";
import { layoutSchema } from "@/lib/layout";
import { SAMPLE_NAME, SAMPLE_SOURCE } from "@/lib/sample";
import { decodeWorkspace, INITIAL_WORKSPACE, STORAGE_KEY, type SavedWorkspace } from "@/lib/storage";
import { MAX_SOURCE_BYTES, TABLE_WIDTH, tableHeight, getLinkedTableIds, getTableVisibleFields, type DiagramSchema, type ParseError, type ParseResult, type Positions, type ViewerSettings, type TableDisplayMode } from "@/lib/schema";
import { updateTableHeaderColor } from "@/lib/parse-dbml";
import { addFieldToTable, updateFieldInTable, deleteFieldFromTable, type FieldInput } from "@/lib/dbml-fields";

const SourceEditor = dynamic(() => import("./source-editor"), { ssr: false, loading: () => <div className="source-panel panel-loading">Loading editor…</div> });
const EMPTY_SCHEMA: DiagramSchema = { tables: [], relations: [] };

export function Workspace() {
  const [viewMode, setViewMode] = useState<"dashboard" | "diagram">("dashboard");
  const [availableSchemas, setAvailableSchemas] = useState<any[]>([]);
  const [currentSchema, setCurrentSchema] = useState<any>(null);
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [currentUser, setCurrentUser] = useState<any>(null);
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
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState("");
  const [showDetails, setShowDetails] = useState(true);
  const [detailsPosition, setDetailsPosition] = useState<{ x: number; y: number } | null>(null);
  const [status, setStatus] = useState("Opening your workspace…");
  const [showSearch, setShowSearch] = useState(false);
  const [isAddingField, setIsAddingField] = useState(false);
  const [dashboardTab, setDashboardTab] = useState<"schemas" | "prs">("schemas");
  const [draggingFile, setDraggingFile] = useState(false);
  const diagram = useRef<DiagramInstance | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const helpDialog = useRef<HTMLDialogElement>(null);
  const prDialog = useRef<HTMLDialogElement>(null);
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
      const existing = options.positions ?? latestDocument.current.positions;
      const layout = layoutSchema(result.schema, settings.showNotes, settings.pinnedTables, existing);
      const positions = Object.fromEntries(result.schema.tables.map((table) => [table.id, existing[table.id] ?? layout[table.id]]));
      setSchema(result.schema);
      setDocument((current) => ({
        ...current,
        appliedSource: source,
        positions,
        settings: options.settings ? { ...current.settings, ...options.settings } : current.settings,
        ...(options.name ? { name: options.name } : {}),
      }));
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
      if (typeof saved.settings.showDetails === "boolean") {
        setShowDetails(saved.settings.showDetails);
      } else {
        try {
          const stored = localStorage.getItem("schema:showDetails");
          if (stored !== null) setShowDetails(JSON.parse(stored));
        } catch {}
      }
      if (!saved.settings.tableDisplayMode) {
        try {
          const stored = localStorage.getItem("schema:tableDisplayMode");
          if (stored) saved.settings.tableDisplayMode = JSON.parse(stored);
        } catch {}
      }
      if (typeof saved.settings.hideUnlinked !== "boolean") {
        try {
          const stored = localStorage.getItem("schema:hideUnlinked");
          if (stored !== null) saved.settings.hideUnlinked = JSON.parse(stored);
        } catch {}
      }
      const hasSavedPositions = Object.keys(saved.positions).length > 0;
      await applySource(saved.appliedSource, {
        positions: saved.positions,
        settings: saved.settings,
        fit: !hasSavedPositions,
      });
      if (!cancelled) setReady(true);
    }
    void openWorkspace();
    return () => { cancelled = true; abortRequest.current?.abort(); };
  }, [applySource]);

  useEffect(() => {
    latestDocument.current = document;
    if (!ready) return;
    const save = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(latestDocument.current));
        const schemaKey = currentSchema?.id || latestDocument.current.name;
        localStorage.setItem(`schema:positions:${schemaKey}`, JSON.stringify(latestDocument.current.positions));
        localStorage.setItem(`schema:pinned:${schemaKey}`, JSON.stringify(latestDocument.current.settings.pinnedTables || {}));
      } catch {
        setStorageWarning(true);
      }
      if (currentSchema) {
        fetch(`/api/schemas/${currentSchema.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pinned_tables: JSON.stringify(latestDocument.current.settings.pinnedTables || {}),
            layout_positions: JSON.stringify(latestDocument.current.positions || {}),
          }),
        }).catch(() => {});
      }
    };
    const timer = setTimeout(save, 450);
    const onVisibility = () => { if (window.document.visibilityState === "hidden") save(); };
    window.addEventListener("pagehide", save);
    window.document.addEventListener("visibilitychange", onVisibility);
    return () => { clearTimeout(timer); window.removeEventListener("pagehide", save); window.document.removeEventListener("visibilitychange", onVisibility); };
  }, [document, ready, currentSchema]);

  const inspect = useCallback((tableId: string, fieldName?: string) => {
    setSelectedTable(tableId); setSelectedField(fieldName ?? null); setSelectedRelation(null);
  }, []);
  const navigate = useCallback((tableId: string, fieldName?: string) => {
    let node = diagram.current?.getNode(tableId);
    if (!node) {
      if (latestDocument.current.settings.hideUnlinked) {
        setDocument((current) => ({
          ...current,
          settings: { ...current.settings, hideUnlinked: false },
        }));
        setTimeout(() => navigate(tableId, fieldName), 50);
        return;
      }
      return;
    }
    setSelectedTable(tableId);
    setSelectedField(fieldName ?? null);
    setSelectedRelation(null);
    setMobileExplorer(false);
    if (latestDocument.current.settings.showDetails !== false) {
      setShowDetails(true);
    }

    const zoom = latestDocument.current.settings.jumpZoom / 100;
    const canvasContainer = window.document.querySelector(".diagram-canvas") as HTMLElement | null;
    const containerHeight = canvasContainer?.clientHeight || window.innerHeight || 800;
    const headerScreenTop = 80;

    const displayMode: TableDisplayMode = latestDocument.current.settings.tableDisplayMode ?? node.data.displayMode ?? "all";
    const foreignKeys = node.data.foreignKeyFieldNames ?? [];
    const connectedFields = node.data.connectedFields ?? [];
    const visibleFields = getTableVisibleFields(node.data.table, displayMode, foreignKeys, connectedFields);

    let targetY: number;

    if (fieldName && displayMode !== "headers") {
      const visibleIndex = visibleFields.findIndex((f) => f.name === fieldName);
      if (visibleIndex >= 0) {
        // Field is visible in current mode: center viewport on this field row
        targetY = node.position.y + 67 + visibleIndex * 32 + 16;
      } else {
        // Field is hidden in current mode (e.g. non-key in keys-only mode): focus on table header view
        targetY = node.position.y + (containerHeight / 2 - headerScreenTop) / zoom;
      }
    } else {
      // Table jump (or headers-only mode): start with the table header view at the top of the canvas
      targetY = node.position.y + (containerHeight / 2 - headerScreenTop) / zoom;
    }

    void diagram.current?.setCenter(
      node.position.x + TABLE_WIDTH / 2,
      targetY,
      { zoom, duration: motionDuration() }
    );
    setStatus(`Centered ${node.data.table.name}${fieldName ? ` (${fieldName})` : ""} at ${latestDocument.current.settings.jumpZoom}% zoom.`);
  }, []);
  const selectRelation = useCallback((id: string) => { setSelectedRelation(id); setSelectedTable(null); setSelectedField(null); }, []);
  const clearSelection = useCallback(() => { setSelectedTable(null); setSelectedField(null); setSelectedRelation(null); }, []);
  const toggleDetails = useCallback(() => {
    setShowDetails((current) => {
      const next = !current;
      if (next && !selectedTable && !selectedRelation && schema.tables.length > 0) {
        setSelectedTable(schema.tables[0].id);
      }
      setDocument((doc) => ({
        ...doc,
        settings: { ...doc.settings, showDetails: next },
      }));
      try {
        localStorage.setItem("schema:showDetails", JSON.stringify(next));
      } catch {}
      setStatus(next ? "Table & field details enabled." : "Table & field details disabled.");
      return next;
    });
  }, [selectedTable, selectedRelation, schema.tables]);
  const togglePinTable = useCallback((tableId: string) => {
    let nextPinned: Record<string, boolean> = {};
    setDocument((current) => {
      nextPinned = { ...(current.settings.pinnedTables ?? {}) };
      if (nextPinned[tableId]) {
        delete nextPinned[tableId];
      } else {
        nextPinned[tableId] = true;
      }
      return { ...current, settings: { ...current.settings, pinnedTables: nextPinned } };
    });
    const table = schema.tables.find((t) => t.id === tableId);
    const isNowPinned = !document.settings.pinnedTables?.[tableId];
    setStatus(`${table ? table.name : "Table"} ${isNowPinned ? "pinned & locked permanently" : "unpinned"}.`);

    const schemaKey = currentSchema?.id || document.name;
    try {
      localStorage.setItem(`schema:pinned:${schemaKey}`, JSON.stringify(nextPinned));
      localStorage.setItem(`schema:positions:${schemaKey}`, JSON.stringify(document.positions));
    } catch {}

    if (currentSchema) {
      void fetch(`/api/schemas/${currentSchema.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pinned_tables: JSON.stringify(nextPinned),
          layout_positions: JSON.stringify(document.positions),
        }),
      });
    }
  }, [schema.tables, document.settings.pinnedTables, document.positions, document.name, currentSchema]);

  const toggleLockAll = useCallback(() => {
    const allPinned = schema.tables.length > 0 && schema.tables.every((t) => document.settings.pinnedTables?.[t.id]);
    const nextPinned: Record<string, boolean> = {};
    if (!allPinned) {
      schema.tables.forEach((t) => { nextPinned[t.id] = true; });
    }
    setDocument((current) => ({
      ...current,
      settings: { ...current.settings, pinnedTables: nextPinned }
    }));
    setStatus(allPinned ? "All table positions unlocked." : "All table positions pinned & locked permanently.");

    const schemaKey = currentSchema?.id || document.name;
    try {
      localStorage.setItem(`schema:pinned:${schemaKey}`, JSON.stringify(nextPinned));
      localStorage.setItem(`schema:positions:${schemaKey}`, JSON.stringify(document.positions));
    } catch {}

    if (currentSchema) {
      void fetch(`/api/schemas/${currentSchema.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pinned_tables: JSON.stringify(nextPinned),
          layout_positions: JSON.stringify(document.positions),
        }),
      });
    }
  }, [schema.tables, document.settings.pinnedTables, document.positions, document.name, currentSchema]);

  const toggleHideUnlinked = useCallback(() => {
    setDocument((current) => {
      const next = !current.settings.hideUnlinked;
      const nextSettings = { ...current.settings, hideUnlinked: next };
      try {
        localStorage.setItem("schema:hideUnlinked", JSON.stringify(next));
      } catch {}
      setStatus(next ? "Hiding tables with no relationships." : "Showing all tables.");
      return { ...current, settings: nextSettings };
    });
  }, []);

  const cycleDisplayMode = useCallback(() => {
    setDocument((current) => {
      const currentMode = current.settings.tableDisplayMode ?? "all";
      const nextMode: TableDisplayMode =
        currentMode === "all" ? "keys" : currentMode === "keys" ? "headers" : "all";
      const nextSettings = { ...current.settings, tableDisplayMode: nextMode };
      try {
        localStorage.setItem("schema:tableDisplayMode", JSON.stringify(nextMode));
      } catch {}
      const label =
        nextMode === "keys"
          ? "Key(s) only"
          : nextMode === "headers"
          ? "Table headers only"
          : "All fields";
      setStatus(`Table view changed to: ${label}.`);
      return { ...current, settings: nextSettings };
    });
  }, []);

  const linkedTableIds = useMemo(() => getLinkedTableIds(schema.relations), [schema.relations]);
  const unlinkedCount = useMemo(() => {
    return schema.tables.filter((t) => !linkedTableIds.has(t.id)).length;
  }, [schema.tables, linkedTableIds]);

  const changePositions = useCallback((positions: Positions) => {
    setDocument((current) => ({ ...current, positions }));
    const schemaKey = currentSchema?.id || document.name;
    try {
      localStorage.setItem(`schema:positions:${schemaKey}`, JSON.stringify(positions));
    } catch {}
  }, [currentSchema?.id, document.name]);
  const changeSettings = useCallback((settings: ViewerSettings) => {
    setDocument((current) => ({ ...current, settings }));
    if (typeof settings.showDetails === "boolean") {
      setShowDetails(settings.showDetails);
      try {
        localStorage.setItem("schema:showDetails", JSON.stringify(settings.showDetails));
      } catch {}
    }
  }, []);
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

  const handleAddField = useCallback(async (tableId: string, fieldData: FieldInput) => {
    const table = schema.tables.find((t) => t.id === tableId);
    if (!table) return;
    try {
      const nextSource = addFieldToTable(document.source, table.name, fieldData);
      setDocument((current) => ({ ...current, source: nextSource }));
      await applySource(nextSource, { fit: false });
      if (currentSchema?.owner_id === currentUser?.id) {
        await fetch(`/api/schemas/${currentSchema.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source_dbml: nextSource })
        });
      }
      setSelectedTable(tableId);
      setSelectedField(fieldData.name);
      setIsAddingField(false);
      setStatus(`Added field "${fieldData.name}" to "${table.name}".`);
    } catch (err: any) {
      setStatus(`Failed to add field: ${err.message}`);
    }
  }, [schema.tables, document.source, applySource, currentSchema, currentUser]);

  const handleUpdateField = useCallback(async (tableId: string, oldFieldName: string, fieldData: FieldInput) => {
    const table = schema.tables.find((t) => t.id === tableId);
    if (!table) return;
    try {
      const nextSource = updateFieldInTable(document.source, table.name, oldFieldName, fieldData);
      setDocument((current) => ({ ...current, source: nextSource }));
      await applySource(nextSource, { fit: false });
      if (currentSchema?.owner_id === currentUser?.id) {
        await fetch(`/api/schemas/${currentSchema.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source_dbml: nextSource })
        });
      }
      setSelectedTable(tableId);
      setSelectedField(fieldData.name);
      setStatus(`Updated field "${fieldData.name}" in "${table.name}".`);
    } catch (err: any) {
      setStatus(`Failed to update field: ${err.message}`);
    }
  }, [schema.tables, document.source, applySource, currentSchema, currentUser]);

  const handleDeleteField = useCallback(async (tableId: string, fieldName: string) => {
    const table = schema.tables.find((t) => t.id === tableId);
    if (!table) return;
    try {
      const nextSource = deleteFieldFromTable(document.source, table.name, fieldName);
      setDocument((current) => ({ ...current, source: nextSource }));
      await applySource(nextSource, { fit: false });
      if (currentSchema?.owner_id === currentUser?.id) {
        await fetch(`/api/schemas/${currentSchema.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source_dbml: nextSource })
        });
      }
      setSelectedTable(tableId);
      setSelectedField(null);
      setStatus(`Deleted field "${fieldName}" from "${table.name}".`);
    } catch (err: any) {
      setStatus(`Failed to delete field: ${err.message}`);
    }
  }, [schema.tables, document.source, applySource, currentSchema, currentUser]);

  const handleStartAddField = useCallback((tableId: string) => {
    setSelectedTable(tableId);
    setSelectedField(null);
    setSelectedRelation(null);
    setShowDetails(true);
    setIsAddingField(true);
  }, []);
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

  async function loadSchemaById(id: string) {
    if (dirty && !window.confirm("Replace your unapplied DBML changes with this schema?")) return;
    try {
      setBusy(true);
      const response = await fetch(`/api/schemas/${id}`);
      const schemaData = await response.json();
      if (schemaData.error) throw new Error(schemaData.error);
      
      const remarksRes = await fetch(`/api/schemas/${id}/remarks`);
      const remarksData = await remarksRes.json();
      const remarksMap: Record<string, string> = {};
      if (Array.isArray(remarksData)) {
        remarksData.forEach((r: any) => {
          remarksMap[r.target_name] = r.remark_text;
        });
      }

      let schemaPinned: Record<string, boolean> = {};
      try {
        if (schemaData.pinned_tables) {
          schemaPinned = typeof schemaData.pinned_tables === "string" ? JSON.parse(schemaData.pinned_tables) : schemaData.pinned_tables;
        } else {
          const local = localStorage.getItem(`schema:pinned:${id}`) || localStorage.getItem(`schema:pinned:${schemaData.name}`);
          if (local) schemaPinned = JSON.parse(local);
        }
      } catch {}

      let schemaPositions: Positions = {};
      try {
        if (schemaData.layout_positions) {
          schemaPositions = typeof schemaData.layout_positions === "string" ? JSON.parse(schemaData.layout_positions) : schemaData.layout_positions;
        } else {
          const local = localStorage.getItem(`schema:positions:${id}`) || localStorage.getItem(`schema:positions:${schemaData.name}`);
          if (local) schemaPositions = JSON.parse(local);
        }
      } catch {}

      setCurrentSchema(schemaData);
      setRemarks(remarksMap);
      const hasSavedPositions = Object.keys(schemaPositions).length > 0;
      setDocument((current) => ({
        ...current,
        source: schemaData.source_dbml,
        name: schemaData.name,
        positions: schemaPositions,
        settings: { ...current.settings, pinnedTables: schemaPinned },
      }));
      await applySource(schemaData.source_dbml, {
        name: schemaData.name,
        positions: schemaPositions,
        settings: { ...latestDocument.current.settings, pinnedTables: schemaPinned },
        fit: !hasSavedPositions,
      });
      setStatus(`Loaded schema: ${schemaData.name}`);
      setViewMode("diagram");
    } catch { setStatus("Couldn’t load that schema. Please try again."); setBusy(false); }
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

  const fetchSchemas = useCallback(() => {
    fetch("/api/schemas").then(r => r.json()).then(setAvailableSchemas);
  }, []);

  useEffect(() => {
    fetch("/api/auth").then(r => r.json()).then(data => setCurrentUser(data.user || null));
    fetchSchemas();
  }, [fetchSchemas]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "f" || e.key === "F")) {
        const target = e.target as HTMLElement | null;
        if (target?.closest(".cm-editor")) return;
        if (viewMode !== "diagram") return;
        e.preventDefault();
        setShowSearch(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewMode]);

  async function handleRemarkChange(targetType: "table" | "field", targetName: string, text: string) {
    if (!currentSchema) return;
    setRemarks(prev => ({ ...prev, [targetName]: text }));
    await fetch(`/api/schemas/${currentSchema.id}/remarks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetType, targetName, remarkText: text })
    });
  }

  async function handleRenameSchema() {
    if (!editedName.trim() || !currentSchema) {
      setIsEditingName(false);
      return;
    }
    const newName = editedName.trim();
    try {
      const res = await fetch(`/api/schemas/${currentSchema.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName })
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "Failed to rename schema");

      setCurrentSchema((prev: any) => prev ? { ...prev, name: newName } : null);
      setDocument((prev) => ({
        ...prev,
        name: newName.endsWith(".dbml") ? newName : `${newName}.dbml`
      }));
      setIsEditingName(false);
      setStatus(`Schema renamed to "${newName}".`);
      fetchSchemas();
    } catch (err: any) {
      setStatus(`Failed to rename schema: ${err.message}`);
    }
  }

  return <div className="workspace" onDragEnter={(event) => { if (!event.dataTransfer.types.includes("Files")) return; event.preventDefault(); dragDepth.current++; setDraggingFile(true); }} onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }} onDragLeave={(event) => { event.preventDefault(); dragDepth.current--; if (dragDepth.current <= 0) setDraggingFile(false); }} onDrop={(event) => { event.preventDefault(); dragDepth.current = 0; setDraggingFile(false); void importFile(event.dataTransfer.files[0]); }}>
    <a className="skip-link" href="#diagram-workspace">Skip to diagram</a>
    <TopNav
      currentDocumentName={document.name.replace(/\.dbml$/i, "")}
      onSchemaSelect={loadSchemaById}
      storageWarning={storageWarning}
      onHomeClick={() => { fetchSchemas(); setDashboardTab("schemas"); setViewMode("dashboard"); }}
      onPullRequestsClick={() => { fetchSchemas(); setDashboardTab("prs"); setViewMode("dashboard"); }}
      viewMode={viewMode}
    />

    {viewMode === "dashboard" ? (
      <Dashboard schemas={availableSchemas} onSelectSchema={loadSchemaById} onSchemaForked={fetchSchemas} currentUser={currentUser} initialTab={dashboardTab} />
    ) : (
      <main className={`workspace-body ${showExplorer ? "" : "explorer-hidden"} ${showEditor ? "editor-open" : ""} ${mobileExplorer ? "mobile-explorer-open" : ""}`}>
        {showExplorer && <Explorer schema={schema} selectedTable={selectedTable} selectedField={selectedField} selectedRelation={selectedRelation} onNavigate={navigate} onInspect={inspect} onRelationSelect={selectRelation} onClear={clearSelection} onClose={() => setMobileExplorer(false)} />}
        <section className="main-panel" id="diagram-workspace" tabIndex={-1}>
          <div className="workspace-titlebar">
            <div>
              <div className="eyebrow">YOUR DATABASE, CONNECTED</div>
              {isEditingName ? (
                <div className="schema-rename-form">
                  <input
                    autoFocus
                    type="text"
                    value={editedName}
                    onChange={(e) => setEditedName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleRenameSchema();
                      if (e.key === "Escape") setIsEditingName(false);
                    }}
                    className="schema-rename-input"
                    placeholder="Enter schema name..."
                  />
                  <button className="icon-button rename-save-btn" onClick={handleRenameSchema} title="Save schema name" aria-label="Save schema name">
                    <Check size={16} />
                  </button>
                  <button className="icon-button rename-cancel-btn" onClick={() => setIsEditingName(false)} title="Cancel rename" aria-label="Cancel rename">
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <div className="schema-title-container">
                  <h1>{document.name.replace(/\.dbml$/i, "").replace(/[_-]/g, " ")}<span className="file-type">.dbml</span></h1>
                  {currentSchema && (
                    <button
                      className="icon-button rename-trigger-btn"
                      onClick={() => {
                        setEditedName(currentSchema.name || document.name.replace(/\.dbml$/i, ""));
                        setIsEditingName(true);
                      }}
                      title="Rename schema"
                      aria-label="Rename schema"
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                </div>
              )}
              <p>Every table has a place. Every connection tells a story.</p>
            </div>
            <div className="document-actions">
              {currentSchema?.is_source_of_truth === 0 && (
                <button
                  className="button button-pr"
                  onClick={() => prDialog.current?.showModal()}
                  title="Submit Pull Request to Canonical Schema"
                >
                  <GitPullRequest size={14} />
                  <span className="button-label">Submit PR</span>
                  <span className="pr-badge">Fork</span>
                </button>
              )}
              <button className="button secondary" onClick={downloadSource}><ArrowDownToLine size={15} /><span className="button-label">Export</span></button>
              <button className="button primary" onClick={() => fileInput.current?.click()} disabled={busy}><Upload size={15} /><span className="button-label">Import DBML</span></button>
            </div>
          </div>
          <div className="diagram-shell">
            <div className="diagram-toolbar">
              <div className="toolbar-left">
                <button
                  className="icon-button explorer-toggle"
                  onClick={() => {
                    if (window.innerWidth <= 700) {
                      setShowExplorer(true);
                      setMobileExplorer(!mobileExplorer);
                    } else setShowExplorer(!showExplorer);
                  }}
                  aria-label={showExplorer ? "Toggle explorer" : "Show explorer"}
                  title="Toggle explorer"
                >
                  {showExplorer ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
                </button>
                <span className="toolbar-separator" />
                <span className="diagram-tab"><GitBranch size={15} />Diagram</span>
                <span className="diagram-counts">
                  <span>{schema.tables.length} tables</span>
                  <span className="count-dot">·</span>
                  <span>{schema.relations.length} links</span>
                </span>
              </div>
              <div className="toolbar-right">
                {schema.tables.length > 0 && (
                  <button
                    className={`button small ${schema.tables.every((t) => document.settings.pinnedTables?.[t.id]) ? "details-toggle active" : "ghost"}`}
                    onClick={toggleLockAll}
                    title={schema.tables.every((t) => document.settings.pinnedTables?.[t.id]) ? "All tables are locked (click to unlock all)" : "Lock all table positions"}
                    aria-pressed={Boolean(schema.tables.every((t) => document.settings.pinnedTables?.[t.id]))}
                  >
                    {schema.tables.every((t) => document.settings.pinnedTables?.[t.id]) ? <Lock size={15} /> : <Unlock size={15} />}
                    <span className="toolbar-button-label">{schema.tables.every((t) => document.settings.pinnedTables?.[t.id]) ? "Locked" : "Lock all"}</span>
                  </button>
                )}
                {schema.tables.length > 0 && (
                  <button
                    className={`button small ${document.settings.hideUnlinked ? "details-toggle active" : "ghost"}`}
                    onClick={toggleHideUnlinked}
                    title={
                      document.settings.hideUnlinked
                        ? `Show all tables (${unlinkedCount} standalone currently hidden)`
                        : `Hide tables with no relationships (${unlinkedCount} standalone)`
                    }
                    aria-pressed={Boolean(document.settings.hideUnlinked)}
                  >
                    <Unlink size={15} />
                    <span className="toolbar-button-label">
                      {document.settings.hideUnlinked ? "Unlinked hidden" : "Hide unlinked"}
                    </span>
                    {unlinkedCount > 0 && !document.settings.hideUnlinked && (
                      <span className="unlinked-count-badge">{unlinkedCount}</span>
                    )}
                  </button>
                )}
                {schema.tables.length > 0 && (
                  <button
                    className={`button small ${document.settings.tableDisplayMode && document.settings.tableDisplayMode !== "all" ? "details-toggle active" : "ghost"}`}
                    onClick={cycleDisplayMode}
                    title={
                      (document.settings.tableDisplayMode ?? "all") === "all"
                        ? "Table view: All fields (click to show Keys only)"
                        : document.settings.tableDisplayMode === "keys"
                        ? "Table view: Key(s) only (click to show Headers only)"
                        : "Table view: Headers only (click to show All fields)"
                    }
                    aria-pressed={Boolean(document.settings.tableDisplayMode && document.settings.tableDisplayMode !== "all")}
                  >
                    {(document.settings.tableDisplayMode ?? "all") === "headers" ? (
                      <Table2 size={15} />
                    ) : document.settings.tableDisplayMode === "keys" ? (
                      <KeyRound size={15} />
                    ) : (
                      <Layers size={15} />
                    )}
                    <span className="toolbar-button-label">
                      {(document.settings.tableDisplayMode ?? "all") === "headers"
                        ? "Headers only"
                        : document.settings.tableDisplayMode === "keys"
                        ? "Keys only"
                        : "All fields"}
                    </span>
                  </button>
                )}
                <button
                  className={`button small ${showDetails ? "details-toggle active" : "ghost"}`}
                  onClick={toggleDetails}
                  aria-pressed={showDetails}
                  title={showDetails ? "Table & field details enabled (click to disable)" : "Table & field details disabled (click to enable)"}
                >
                  {showDetails ? <Eye size={15} /> : <EyeOff size={15} />}
                  <span className="toolbar-button-label">Details</span>
                </button>
                <button
                  className="button ghost small"
                  onClick={() => {
                    setDocument((current) => ({
                      ...current,
                      positions: layoutSchema(
                        schema,
                        current.settings.showNotes,
                        current.settings.pinnedTables,
                        current.positions
                      ),
                    }));
                    fitDiagram();
                    setStatus("Tables arranged automatically (preserving pinned tables).");
                  }}
                  disabled={busy || !schema.tables.length}
                  title="Arrange tables automatically (pinned tables stay in place)"
                >
                  <LayoutGrid size={15} />
                  <span className="toolbar-button-label">Auto layout</span>
                </button>
                <button
                  className={`button small ${showEditor ? "editor-toggle active" : "ghost"}`}
                  onClick={() => setShowEditor(!showEditor)}
                  aria-pressed={showEditor}
                >
                  <Code2 size={16} />
                  <span className="toolbar-button-label">DBML editor</span>
                  {dirty && <i className="unsaved-dot" />}
                </button>
                <button
                  className="button small ghost"
                  onClick={() => settingsDialog.current?.showModal()}
                  title="Viewer settings"
                  aria-label="Viewer settings"
                >
                  <SlidersHorizontal size={15} />
                  <span className="toolbar-button-label">Settings</span>
                </button>
              </div>
            </div>
            <div className="canvas-and-editor">
              {showEditor && <SourceEditor source={document.source} name={document.name} dirty={dirty} busy={busy} error={error} onChange={(source) => setDocument((current) => ({ ...current, source }))} onApply={async () => { 
                await applySource(document.source, { fit: schema.tables.length === 0 }); 
                if (currentSchema?.owner_id === currentUser?.id) {
                  await fetch(`/api/schemas/${currentSchema.id}`, { 
                    method: "PATCH", 
                    headers: { "Content-Type": "application/json" }, 
                    body: JSON.stringify({ source_dbml: document.source }) 
                  });
                }
              }} onClose={() => setShowEditor(false)} />}
              <div className="diagram-canvas">
                <ReactFlowProvider><Diagram schema={schema} positions={document.positions} settings={document.settings} selectedTable={selectedTable} selectedField={selectedField} selectedRelation={selectedRelation} onPositionsChange={changePositions} onInspect={inspect} onRelationSelect={selectRelation} onNavigate={navigate} onInit={initializeDiagram} onClearSelection={clearSelection} onSettingsChange={changeSettings} onTogglePin={togglePinTable} onStartAddField={handleStartAddField} /></ReactFlowProvider>
                {busy && <div className="canvas-loading"><LoaderCircle size={19} className="spin" />{ready ? "Reading your DBML…" : "Opening your workspace…"}</div>}
                {!selectedTable && !selectedRelation && (
                  <div className="canvas-legend">
                    <span><KeyRoundIcon /> Primary key</span>
                    <span><Link2 size={11} className="legend-fk-icon" /> Foreign key</span>
                    <span><span className="legend-required">*</span> Required</span>
                  </div>
                )}
                {showDetails && (selectedTable || selectedRelation) && <DetailsCard schema={schema} selectedTable={selectedTable} selectedField={selectedField} selectedRelation={selectedRelation} position={detailsPosition} onPositionChange={setDetailsPosition} onNavigate={navigate} onInspect={inspect} onClear={clearSelection} onTableColorChange={changeTableColor} remarks={remarks} canEditRemarks={currentSchema?.owner_id === currentUser?.id} onRemarkChange={handleRemarkChange} pinnedTables={document.settings.pinnedTables} onTogglePin={togglePinTable} onAddField={handleAddField} onUpdateField={handleUpdateField} onDeleteField={handleDeleteField} isAddingFieldProp={isAddingField} onSetIsAddingField={setIsAddingField} />}
                <SchemaSearch
                  isOpen={showSearch}
                  onClose={() => setShowSearch(false)}
                  schema={schema}
                  remarks={remarks}
                  onNavigate={navigate}
                />
              </div>
            </div>
            <div className="diagram-bottom"><span><span className="status-dot" />{dirty ? "Diagram shows last applied DBML" : "All connections in view"}</span><span className="interaction-hint">Drag canvas to pan<span>·</span>Scroll to zoom<span>·</span>Hover a link to follow it</span></div>
          </div>
          <footer className="workspace-footer"><span className="status-message" role="status" aria-live="polite">{storageWarning ? "Browser storage is unavailable. Export your DBML to keep your work." : status}</span><span className="version-label">SCHEMA / 0.1</span></footer>
        </section>
      </main>
    )}
    <input ref={fileInput} type="file" accept=".dbml" hidden aria-label="Import DBML file" onChange={(event) => { void importFile(event.target.files?.[0]); event.currentTarget.value = ""; }} />
    <SettingsDialog dialogRef={settingsDialog} settings={document.settings} onChange={changeSettings} />
    <CreatePRDialog
      dialogRef={prDialog}
      currentSchema={currentSchema}
      currentDbml={document.source}
      currentRemarks={remarks}
      currentUser={currentUser}
      onSuccess={() => {
        setStatus("Pull request submitted successfully!");
        fetchSchemas();
        setViewMode("dashboard");
      }}
    />
    <dialog ref={helpDialog} className="settings-dialog" aria-labelledby="help-title"><div className="dialog-content"><div className="dialog-heading"><span className="dialog-icon"><FolderOpen size={21} /></span><form method="dialog"><button className="icon-button" aria-label="Close help"><X size={20} /></button></form></div><h2 id="help-title">Find your way around.</h2><p className="dialog-description">Your DBML, with room to explore.</p><div className="help-steps"><p><Upload size={17} /><span><strong>Bring your schema</strong>Import or drop a .dbml file, up to 2 MB. Use the editor to make changes, then press Apply.</span></p><p><Table2 size={17} /><span><strong>Get the whole picture</strong>Drag table headers to arrange them. Scroll to zoom, or use the canvas controls. Focus a table and use arrow keys to move it.</span></p><p><Play size={17} /><span><strong>Follow the connections</strong>Hover a line to reveal play controls. Choose either table to jump there. Set visibility and destination zoom independently in Settings.</span></p><p><Check size={17} /><span><strong>Keep your work</strong>Source, layout, and settings stay in this browser. Parsing runs on this Next.js server without saving your file. Export downloads your current source, including unapplied edits.</span></p></div><div className="dialog-footer"><button className="button secondary" onClick={loadExample}><FileCode2 size={15} />Load example</button><form method="dialog"><button className="button primary">Got it</button></form></div></div></dialog>
    {draggingFile && <div className="drop-overlay"><div><Upload size={36} /><h2>Drop your DBML here.</h2><p>A fresh perspective on your database.</p></div></div>}
  </div>;
}

function KeyRoundIcon() { return <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="5" cy="5" r="3" /><path d="m7.5 7.5 6 6m-2-2 2-2m-4 0 2-2" /></svg>; }
