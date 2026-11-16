"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { ArrowDownToLine, Check, ChevronLeft, ChevronRight, CircleHelp, Code2, Eye, EyeOff, FileCode2, FolderOpen, GitBranch, GitPullRequest, LayoutGrid, LoaderCircle, PanelLeftClose, PanelLeftOpen, Play, SlidersHorizontal, Table2, Upload, X, Pencil, Lock, Unlock, Pin, PinOff, Link2, Unlink, Layers, KeyRound, Undo2, Redo2, Plus, History, Shuffle, Sparkles, Palette, MessageSquareText, ChevronsRightLeft } from "lucide-react";
import { Diagram, motionDuration, type DiagramInstance } from "./diagram";
import { DetailsCard } from "./details-card";
import { Explorer } from "./explorer";
import { SettingsDialog } from "./settings-dialog";
import { TopNav } from "./top-nav";
import { Dashboard } from "./dashboard";
import { CreatePRDialog } from "./create-pr-dialog";
import { ReviewPRDialog } from "./review-pr-dialog";
import { SchemaSearch } from "./schema-search";
import { TableEditorModal } from "./table-editor-modal";
import { VersionHistoryDialog } from "./version-history-dialog";
import { AuthModal } from "./auth-modal";
import { ChangePasswordModal } from "./change-password-modal";
import { AccountSettingsModal } from "./account-settings-modal";
import { AdminUsersModal } from "./admin-users-modal";
import { DataDictionary } from "./data-dictionary";
import { CatalogView } from "./catalog-view";
import { ConfirmDialog } from "./confirm-dialog";
import { layoutSchema } from "@/lib/layout";
import { SAMPLE_NAME, SAMPLE_SOURCE } from "@/lib/sample";
import { decodeWorkspace, INITIAL_WORKSPACE, STORAGE_KEY, type SavedWorkspace } from "@/lib/storage";
import { MAX_SOURCE_BYTES, TABLE_WIDTH, DEFAULT_REMARKS_COL_WIDTH, tableHeight, getLinkedTableIds, getTableVisibleFields, DEFAULT_SETTINGS, type DiagramSchema, type ParseError, type ParseResult, type Positions, type ViewerSettings, type TableDisplayMode, type SchemaRelation, type SchemaTable } from "@/lib/schema";
import { updateTableHeaderColor, parseDbml } from "@/lib/parse-dbml";
import { addFieldToTable, updateFieldInTable, deleteFieldFromTable, addTableToSchema, deleteTableFromSchema, deleteRelationshipFromSchema, reconnectRelationshipInSchema, type FieldInput, type TableInput } from "@/lib/dbml-fields";
import { generateRandomizedTableColors, getRandomHeaderColor } from "@/lib/colors";

const SourceEditor = dynamic(() => import("./source-editor"), { ssr: false, loading: () => <div className="source-panel panel-loading">Loading editor…</div> });
const EMPTY_SCHEMA: DiagramSchema = { tables: [], relations: [] };

export function Workspace() {
  const [viewMode, setViewMode] = useState<"dashboard" | "diagram" | "dictionary" | "catalog">("dashboard");
  const [availableSchemas, setAvailableSchemas] = useState<any[]>([]);
  const [currentSchema, setCurrentSchema] = useState<any>(null);
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAccountSettingsModal, setShowAccountSettingsModal] = useState(false);
  const [accountSettingsTab, setAccountSettingsTab] = useState<"profile" | "security">("profile");
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [showAdminUsersModal, setShowAdminUsersModal] = useState(false);
  const [authModalPrompt, setAuthModalPrompt] = useState<string | undefined>(undefined);
  const [confirmDialogConfig, setConfirmDialogConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: React.ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: "primary" | "danger" | "warning";
    loading?: boolean;
    onConfirm: () => void;
    onCancel?: () => void;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
  });

  const [document, setDocument] = useState<SavedWorkspace>(INITIAL_WORKSPACE);
  const [schema, setSchema] = useState<DiagramSchema>(EMPTY_SCHEMA);
  const [busy, setBusy] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<ParseError | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [editorMode, setEditorMode] = useState<"docked" | "modal">(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem("schema:editorMode") as "docked" | "modal") || "docked";
    }
    return "docked";
  });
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
  const [isCardFormActive, setIsCardFormActive] = useState(false);
  const [showAddTableModal, setShowAddTableModal] = useState(false);
  const [undoStack, setUndoStack] = useState<
    Array<{ type?: "source" | "layout" | "table_width"; source?: string; positions?: Positions; tableWidth?: number; tableId?: string; description: string }>
  >([]);
  const [redoStack, setRedoStack] = useState<
    Array<{ type?: "source" | "layout" | "table_width"; source?: string; positions?: Positions; tableWidth?: number; tableId?: string; description: string }>
  >([]);
  const [dashboardTab, setDashboardTab] = useState<"schemas" | "prs">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("schema:dashboardTab") as "schemas" | "prs";
      if (saved === "schemas" || saved === "prs") return saved;
    }
    return "schemas";
  });
  const [toolbarPage, setToolbarPage] = useState(0);
  const [draggingFile, setDraggingFile] = useState(false);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [versionTrigger, setVersionTrigger] = useState(0);
  const [latestVersion, setLatestVersion] = useState<{ number: number; name: string | null } | null>(null);
  const [isSavingVersion, setIsSavingVersion] = useState(false);
  const diagram = useRef<DiagramInstance | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const helpDialog = useRef<HTMLDialogElement>(null);
  const prDialog = useRef<HTMLDialogElement>(null);
  const versionHistoryDialog = useRef<HTMLDialogElement>(null);
  const [activeReviewPrId, setActiveReviewPrId] = useState<string | null>(null);
  const workspaceReviewPrRef = useRef<HTMLDialogElement>(null);
  const abortRequest = useRef<AbortController | null>(null);
  const latestDocument = useRef(document);
  latestDocument.current = document;
  const savePositionsTimeout = useRef<NodeJS.Timeout | null>(null);
  const saveSettingsTimeout = useRef<NodeJS.Timeout | null>(null);
  const dragDepth = useRef(0);
  const hasInitialized = useRef(false);
  const dirty = document.source !== document.appliedSource;

  const [userPreferences, setUserPreferences] = useState<{
    settings: Record<string, any>;
    table_colors: Record<string, Record<string, string>>;
    layout_positions: Record<string, Record<string, { x: number; y: number }>>;
  }>({ settings: {}, table_colors: {}, layout_positions: {} });
  const userPreferencesRef = useRef(userPreferences);
  userPreferencesRef.current = userPreferences;

  const applyPersonalColorsToTables = useCallback(
    (tables: SchemaTable[], schemaKey?: string, colorsMap?: Record<string, Record<string, string>>) => {
      const key = schemaKey || currentSchema?.id || latestDocument.current.name;
      const map = colorsMap || userPreferencesRef.current.table_colors;
      const schemaColors = map?.[key] || {};
      if (Object.keys(schemaColors).length === 0) return tables;
      return tables.map((t) => {
        const custom = schemaColors[t.name] || schemaColors[t.id];
        return custom ? { ...t, color: custom } : t;
      });
    },
    [currentSchema?.id]
  );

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
      const layout = layoutSchema(
        result.schema,
        settings.showNotes,
        settings.pinnedTables,
        existing,
        settings.showRemarksColumn,
        settings.remarksColumnWidth ?? settings.remarksTableWidth,
        settings.tableRemarksWidths,
        settings.tableDisplayMode ?? "all",
        remarks
      );
      const positions = Object.fromEntries(result.schema.tables.map((table) => [table.id, existing[table.id] ?? layout[table.id]]));
      const tablesWithColors = applyPersonalColorsToTables(result.schema.tables, options.name || currentSchema?.id);
      setSchema({ ...result.schema, tables: tablesWithColors });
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
  }, [fitDiagram, applyPersonalColorsToTables, currentSchema?.id]);

  const persistUserSettingsToDb = useCallback(
    (nextSettings: Partial<ViewerSettings> & Record<string, any>) => {
      if (saveSettingsTimeout.current) clearTimeout(saveSettingsTimeout.current);
      saveSettingsTimeout.current = setTimeout(() => {
        void fetch("/api/user-preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: currentUser?.id,
            settings: nextSettings,
          }),
        });
      }, 500);
    },
    [currentUser?.id]
  );

  const loadUserPreferences = useCallback(
    async (userId?: string) => {
      try {
        const res = await fetch(`/api/user-preferences${userId ? `?user_id=${userId}` : ""}`);
        const data = await res.json();
        if (data && !data.error) {
          const loadedSettings = data.settings || {};
          const loadedColors = data.table_colors || {};
          const loadedPositions = data.layout_positions || {};
          setUserPreferences({
            settings: loadedSettings,
            table_colors: loadedColors,
            layout_positions: loadedPositions,
          });
          userPreferencesRef.current = {
            settings: loadedSettings,
            table_colors: loadedColors,
            layout_positions: loadedPositions,
          };

          const activeSchemaKey = currentSchema?.id || document.name;
          const personalPositions = loadedPositions[activeSchemaKey] || (currentSchema?.name ? loadedPositions[currentSchema.name] : undefined);

          let resolvedPositions: Positions | null = null;
          if (personalPositions && Object.keys(personalPositions).length > 0) {
            resolvedPositions = personalPositions;
          } else if (currentSchema?.layout_positions) {
            try {
              const parsed = typeof currentSchema.layout_positions === "string"
                ? JSON.parse(currentSchema.layout_positions)
                : currentSchema.layout_positions;
              if (parsed && Object.keys(parsed).length > 0) {
                resolvedPositions = parsed;
              }
            } catch {}
          }

          setDocument((doc) => ({
            ...doc,
            settings: {
              ...doc.settings,
              ...loadedSettings,
            },
            ...(resolvedPositions ? { positions: resolvedPositions } : {}),
          }));
          if (resolvedPositions) {
            latestDocument.current = {
              ...latestDocument.current,
              positions: resolvedPositions,
            };
          }
          if (typeof loadedSettings.showDetails === "boolean") {
            setShowDetails(loadedSettings.showDetails);
          }
          if (loadedSettings.editorMode) {
            setEditorMode(loadedSettings.editorMode);
          }

          setSchema((prev) => {
            if (!prev.tables || prev.tables.length === 0) return prev;
            const updated = applyPersonalColorsToTables(prev.tables, currentSchema?.id, loadedColors);
            return { ...prev, tables: updated };
          });

          return data;
        }
      } catch (err) {
        console.error("Failed to load user preferences:", err);
      }
      return null;
    },
    [applyPersonalColorsToTables, currentSchema?.id]
  );

  const loadSchemaById = useCallback(
    async (id: string, options: { skipConfirm?: boolean } = {}) => {
      const isDirty = latestDocument.current.source !== latestDocument.current.appliedSource;
      if (!options.skipConfirm && isDirty) {
        setConfirmDialogConfig({
          isOpen: true,
          title: "Switch Schema",
          message: "You have unapplied DBML changes. Are you sure you want to switch schemas and replace them?",
          confirmLabel: "Switch Schema",
          variant: "warning",
          onConfirm: () => {
            setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false }));
            loadSchemaById(id, { skipConfirm: true });
          },
          onCancel: () => {
            setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false }));
          },
        });
        return;
      }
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
            const key = r.target_name || (r.target_type === "field" && r.field_name ? `${r.table_name}.${r.field_name}` : r.table_name);
            const text = r.remark_text || r.remark || "";
            if (key && text) {
              remarksMap[key] = text;
            }
          });
        }
        try {
          const localRemarks = JSON.parse(localStorage.getItem(`schema:remarks:${id}`) || localStorage.getItem(`schema:remarks:${schemaData.name}`) || "{}");
          Object.assign(remarksMap, localRemarks);
        } catch {}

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
        let userPersonalPositions =
          userPreferencesRef.current.layout_positions?.[id] ||
          userPreferencesRef.current.layout_positions?.[schemaData.name];

        if (!userPersonalPositions) {
          try {
            const prefRes = await fetch(`/api/user-preferences${currentUser?.id ? `?user_id=${currentUser.id}` : ""}`);
            const prefData = await prefRes.json();
            if (prefData && prefData.layout_positions) {
              userPreferencesRef.current.layout_positions = prefData.layout_positions;
              userPersonalPositions = prefData.layout_positions[id] || prefData.layout_positions[schemaData.name];
            }
          } catch {}
        }

        if (userPersonalPositions && Object.keys(userPersonalPositions).length > 0) {
          schemaPositions = userPersonalPositions;
        } else {
          try {
            if (schemaData.layout_positions && schemaData.layout_positions !== "{}" && schemaData.layout_positions !== "null") {
              schemaPositions = typeof schemaData.layout_positions === "string" ? JSON.parse(schemaData.layout_positions) : schemaData.layout_positions;
            }
          } catch {}
          if (!schemaPositions || Object.keys(schemaPositions).length === 0) {
            try {
              const local = localStorage.getItem(`schema:positions:${id}`) || localStorage.getItem(`schema:positions:${schemaData.name}`);
              if (local) schemaPositions = JSON.parse(local);
            } catch {}
          }
        }

        setCurrentSchema(schemaData);
        setRemarks(remarksMap);

        // Fetch latest version checkpoint info for cloud status pill
        void fetch(`/api/schemas/${id}/versions`)
          .then((r) => r.json())
          .then((vData) => {
            if (vData.versions && vData.versions.length > 0) {
              const top = vData.versions[0];
              setLatestVersion({ number: top.version_number, name: top.name });
            } else {
              setLatestVersion(null);
            }
          })
          .catch(() => {});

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
        setUndoStack([]);
        setRedoStack([]);
        setStatus(`Loaded schema: ${schemaData.name}`);
        setViewMode("diagram");
        setReady(true);
        try {
          localStorage.setItem("schema:activeSchemaId", id);
          localStorage.setItem("schema:viewMode", "diagram");
        } catch {}
      } catch (err: any) {
        setStatus("Couldn’t load that schema. Please try again.");
        setBusy(false);
        throw err;
      }
    },
    [applySource]
  );

  useEffect(() => {
    if (hasInitialized.current) return;
    hasInitialized.current = true;
    let cancelled = false;
    async function openWorkspace() {
      // Defer initialization until the client is mounted, keeping the server render deterministic.
      await Promise.resolve();
      if (cancelled) return;

      const storedActiveId = typeof window !== "undefined" ? localStorage.getItem("schema:activeSchemaId") : null;
      const storedViewMode = typeof window !== "undefined" ? localStorage.getItem("schema:viewMode") : null;

      if (storedActiveId && storedViewMode === "diagram") {
        try {
          await loadSchemaById(storedActiveId, { skipConfirm: true });
          if (!cancelled) setReady(true);
          return;
        } catch {
          // Fallback to local workspace if active schema cannot be fetched
        }
      }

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
      if (typeof saved.settings.showRemarksColumn !== "boolean") {
        try {
          const stored = localStorage.getItem("schema:showRemarksColumn");
          if (stored !== null) saved.settings.showRemarksColumn = JSON.parse(stored);
        } catch {}
      }
      if (typeof saved.settings.remarksColumnWidth !== "number") {
        try {
          const stored = localStorage.getItem("schema:remarksColumnWidth");
          if (stored !== null) saved.settings.remarksColumnWidth = JSON.parse(stored);
        } catch {}
      }
      if (!saved.settings.tableRemarksWidths) {
        try {
          const stored = localStorage.getItem("schema:tableRemarksWidths");
          if (stored !== null) saved.settings.tableRemarksWidths = JSON.parse(stored);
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
  }, [applySource, loadSchemaById]);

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

  const handleNavigateFromDictionary = useCallback(
    (tableIdOrName: string, fieldName?: string) => {
      const targetTable = schema.tables.find(
        (t) =>
          t.id.toLowerCase() === tableIdOrName.toLowerCase() ||
          t.name.toLowerCase() === tableIdOrName.toLowerCase()
      );

      setViewMode("diagram");
      try {
        localStorage.setItem("schema:viewMode", "diagram");
      } catch {}

      if (targetTable) {
        setSelectedTable(targetTable.id);
        setSelectedField(fieldName ?? null);
        setSelectedRelation(null);
        setTimeout(() => {
          navigate(targetTable.id, fieldName);
        }, 120);
      }
    },
    [schema.tables, navigate]
  );
  const selectRelation = useCallback((id: string) => { setSelectedRelation(id); setSelectedTable(null); setSelectedField(null); }, []);
  const clearSelection = useCallback(() => {
    if (isAddingField || isCardFormActive) {
      // Protect active field/relation editor form from accidental canvas pane misclick
      return;
    }
    setSelectedTable(null);
    setSelectedField(null);
    setSelectedRelation(null);
  }, [isAddingField, isCardFormActive]);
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
      persistUserSettingsToDb({ showDetails: next });
      setStatus(next ? "Table & field details enabled." : "Table & field details disabled.");
      return next;
    });
  }, [selectedTable, selectedRelation, schema.tables, persistUserSettingsToDb]);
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
      persistUserSettingsToDb({ hideUnlinked: next });
      setStatus(next ? "Hiding tables with no relationships." : "Showing all tables.");
      return { ...current, settings: nextSettings };
    });
  }, [persistUserSettingsToDb]);

  const cycleDisplayMode = useCallback(() => {
    setDocument((current) => {
      const currentMode = current.settings.tableDisplayMode ?? "all";
      const nextMode: TableDisplayMode =
        currentMode === "all" ? "keys" : currentMode === "keys" ? "headers" : "all";
      const nextSettings = { ...current.settings, tableDisplayMode: nextMode };
      try {
        localStorage.setItem("schema:tableDisplayMode", JSON.stringify(nextMode));
      } catch {}
      persistUserSettingsToDb({ tableDisplayMode: nextMode });
      const label =
        nextMode === "keys"
          ? "Key(s) only"
          : nextMode === "headers"
          ? "Table headers only"
          : "All fields";
      setStatus(`Table view changed to: ${label}.`);
      return { ...current, settings: nextSettings };
    });
  }, [persistUserSettingsToDb]);

  const toggleRemarksColumn = useCallback(() => {
    setDocument((current) => {
      const next = !current.settings.showRemarksColumn;
      const nextSettings = { ...current.settings, showRemarksColumn: next };
      try {
        localStorage.setItem("schema:showRemarksColumn", JSON.stringify(next));
      } catch {}
      persistUserSettingsToDb({ showRemarksColumn: next });
      setStatus(next ? "Remarks (notes) column visible in tables." : "Remarks (notes) column hidden.");
      return { ...current, settings: nextSettings };
    });
  }, [persistUserSettingsToDb]);

  const preResizeRemarksColWidthRef = useRef<{ tableId: string; width: number } | null>(null);

  const handleResizeRemarksColumn = useCallback((tableId: string, newWidth: number, isFinal = true) => {
    const currentTableWidths = latestDocument.current.settings.tableRemarksWidths || {};
    const defaultWidth = latestDocument.current.settings.remarksColumnWidth || DEFAULT_REMARKS_COL_WIDTH;
    const currentWidth = currentTableWidths[tableId] ?? defaultWidth;

    if (!isFinal) {
      if (!preResizeRemarksColWidthRef.current || preResizeRemarksColWidthRef.current.tableId !== tableId) {
        preResizeRemarksColWidthRef.current = { tableId, width: currentWidth };
      }
      return;
    }

    const prevWidth = preResizeRemarksColWidthRef.current?.tableId === tableId
      ? preResizeRemarksColWidthRef.current.width
      : currentWidth;
    preResizeRemarksColWidthRef.current = null;

    const tableName = schema.tables.find((t) => t.id === tableId)?.name || tableId;

    if (prevWidth !== newWidth) {
      setUndoStack((prev) => [
        ...prev.slice(-49),
        {
          type: "table_width",
          tableId,
          tableWidth: prevWidth,
          description: `Resize remarks column for ${tableName} to ${newWidth}px`,
        },
      ]);
      setRedoStack([]);
    }

    const nextTableWidths = {
      ...(latestDocument.current.settings.tableRemarksWidths || {}),
      [tableId]: newWidth,
    };

    setDocument((current) => ({
      ...current,
      settings: {
        ...current.settings,
        tableRemarksWidths: nextTableWidths,
      },
    }));
    latestDocument.current = {
      ...latestDocument.current,
      settings: {
        ...latestDocument.current.settings,
        tableRemarksWidths: nextTableWidths,
      },
    };

    try {
      localStorage.setItem("schema:tableRemarksWidths", JSON.stringify(nextTableWidths));
    } catch {}

    persistUserSettingsToDb({ tableRemarksWidths: nextTableWidths });
    setStatus(`Remarks column for ${tableName} set to ${newWidth}px.`);
  }, [schema.tables, persistUserSettingsToDb]);

  const linkedTableIds = useMemo(() => getLinkedTableIds(schema.relations), [schema.relations]);
  const unlinkedCount = useMemo(() => {
    return schema.tables.filter((t) => !linkedTableIds.has(t.id)).length;
  }, [schema.tables, linkedTableIds]);

  const persistPositionsToDb = useCallback(
    (positionsToSave: Positions) => {
      const schemaKey = currentSchema?.id || document.name;
      try {
        localStorage.setItem(`schema:positions:${schemaKey}`, JSON.stringify(positionsToSave));
      } catch {}

      // Update in-memory userPreferences
      setUserPreferences((prev) => {
        const nextLayout = { ...(prev.layout_positions || {}) };
        nextLayout[schemaKey] = positionsToSave;
        userPreferencesRef.current = { ...prev, layout_positions: nextLayout };
        return { ...prev, layout_positions: nextLayout };
      });

      // Persist to user_preferences in SQLite (persistent per user preference)
      setIsSavingVersion(true);
      void fetch("/api/user-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUser?.id,
          layout_positions: {
            [schemaKey]: positionsToSave,
          },
        }),
      }).finally(() => {
        setIsSavingVersion(false);
      });

      // If viewing a user fork (is_source_of_truth === 0), also update fork schema row
      if (currentSchema?.id && currentSchema.is_source_of_truth === 0) {
        void fetch(`/api/schemas/${currentSchema.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            layout_positions: JSON.stringify(positionsToSave),
          }),
        }).catch(() => {});
      }
    },
    [currentSchema?.id, currentSchema?.is_source_of_truth, document.name, currentUser?.id]
  );

  const changePositions = useCallback(
    (positions: Positions) => {
      setDocument((current) => ({ ...current, positions }));
      latestDocument.current = { ...latestDocument.current, positions };
      const schemaKey = currentSchema?.id || document.name;
      try {
        localStorage.setItem(`schema:positions:${schemaKey}`, JSON.stringify(positions));
      } catch {}

      // Debounced DB persistence (e.g. 600ms after last drag/keyboard change)
      if (savePositionsTimeout.current) clearTimeout(savePositionsTimeout.current);
      savePositionsTimeout.current = setTimeout(() => {
        persistPositionsToDb(positions);
      }, 600);
    },
    [currentSchema?.id, document.name, persistPositionsToDb]
  );

  const preDragPositionsRef = useRef<Positions | null>(null);

  const handleNodeDragStart = useCallback(() => {
    preDragPositionsRef.current = { ...latestDocument.current.positions };
  }, []);

  const handleNodeDragStop = useCallback((newPositions?: Positions) => {
    if (savePositionsTimeout.current) clearTimeout(savePositionsTimeout.current);
    const currentPos = newPositions || latestDocument.current.positions;
    persistPositionsToDb(currentPos);

    if (preDragPositionsRef.current) {
      let hasChanged = false;
      for (const [key, pos] of Object.entries(currentPos)) {
        const prev = preDragPositionsRef.current[key];
        if (!prev || prev.x !== pos.x || prev.y !== pos.y) {
          hasChanged = true;
          break;
        }
      }
      if (hasChanged) {
        const savedPreDrag = preDragPositionsRef.current;
        setUndoStack((prev) => [
          ...prev.slice(-49),
          {
            type: "layout",
            description: "Move table",
            positions: savedPreDrag,
          },
        ]);
        setRedoStack([]);
      }
      preDragPositionsRef.current = null;
    }
  }, [persistPositionsToDb]);

  const changeSettings = useCallback(
    (settings: ViewerSettings) => {
      setDocument((current) => ({ ...current, settings }));
      if (typeof settings.showDetails === "boolean") {
        setShowDetails(settings.showDetails);
        try {
          localStorage.setItem("schema:showDetails", JSON.stringify(settings.showDetails));
        } catch {}
      }
      persistUserSettingsToDb(settings);
    },
    [persistUserSettingsToDb]
  );

  const handleResetAllPreferences = useCallback(async () => {
    setConfirmDialogConfig({
      isOpen: true,
      title: "Reset Diagram Settings",
      message: "Reset all your diagram layout and display preferences to system defaults?",
      confirmLabel: "Reset Settings",
      variant: "warning",
      onConfirm: async () => {
        setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`/api/user-preferences?user_id=${currentUser?.id || ""}`, {
            method: "DELETE",
          });
          if (res.ok) {
            let canonicalPositions: Positions = {};
            if (currentSchema?.layout_positions) {
              try {
                canonicalPositions =
                  typeof currentSchema.layout_positions === "string"
                    ? JSON.parse(currentSchema.layout_positions)
                    : currentSchema.layout_positions;
              } catch {}
            }
            setUserPreferences({
              settings: {},
              table_colors: {},
              layout_positions: {},
            });
            userPreferencesRef.current = {
              settings: {},
              table_colors: {},
              layout_positions: {},
            };
            setDocument((doc) => ({
              ...doc,
              settings: { ...DEFAULT_SETTINGS },
              ...(Object.keys(canonicalPositions).length > 0 ? { positions: canonicalPositions } : {}),
            }));
            if (Object.keys(canonicalPositions).length > 0) {
              latestDocument.current.positions = canonicalPositions;
            }
            setShowDetails(DEFAULT_SETTINGS.showDetails ?? true);
            setStatus("Reset all diagram viewer preferences to system defaults.");
          }
        } catch {
          setStatus("Could not reset preferences.");
        }
      },
      onCancel: () => {
        setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false }));
      },
    });
  }, [currentUser?.id, currentSchema?.layout_positions]);

  // Real-time broadcast channel to react to version creations across tabs
  useEffect(() => {
    if (typeof window === "undefined" || !("BroadcastChannel" in window) || !currentSchema?.id) return;
    const bc = new BroadcastChannel("schema_version_events");
    bc.onmessage = (event) => {
      if (event.data?.schemaId === currentSchema.id) {
        if (event.data?.type === "VERSIONS_RESET" && event.data?.version) {
          const v = event.data.version;
          setLatestVersion({ number: v.version_number, name: v.name });
          setVersionTrigger((prev) => prev + 1);
          setStatus("All schema backups were reset to baseline.");
        } else if (event.data?.version) {
          const v = event.data.version;
          setLatestVersion({ number: v.version_number, name: v.name });
          setVersionTrigger((prev) => prev + 1);
        }
      }
    };
    return () => {
      bc.close();
    };
  }, [currentSchema?.id]);

  const recordVersionSnapshot = useCallback(
    async (
      description: string,
      source: string,
      isManual: boolean = false,
      name?: string | null
    ) => {
      if (!currentSchema?.id) return;
      setIsSavingVersion(true);
      try {
        const res = await fetch(`/api/schemas/${currentSchema.id}/versions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name || null,
            description,
            source_dbml: source,
            layout_positions: JSON.stringify(latestDocument.current.positions || {}),
            pinned_tables: JSON.stringify(latestDocument.current.settings.pinnedTables || {}),
            is_manual: isManual,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.version) {
            setLatestVersion({
              number: data.version.version_number,
              name: data.version.name,
            });
            setVersionTrigger((v) => v + 1);
            if (typeof window !== "undefined" && "BroadcastChannel" in window) {
              try {
                const bc = new BroadcastChannel("schema_version_events");
                bc.postMessage({ type: "VERSION_CREATED", schemaId: currentSchema.id, version: data.version });
                bc.close();
              } catch {}
            }
          }
        }
      } catch (err) {
        console.warn("Failed to record version snapshot:", err);
      } finally {
        setIsSavingVersion(false);
      }
    },
    [currentSchema?.id]
  );

  const handleOpenHistory = useCallback(() => {
    setShowVersionHistory(true);
    setVersionTrigger((v) => v + 1);
    versionHistoryDialog.current?.showModal();
  }, []);

  const mutateSource = useCallback(
    async (nextSource: string, description: string) => {
      const currentSource = document.source;
      setUndoStack((prev) => [...prev.slice(-49), { type: "source", source: currentSource, description }]);
      setRedoStack([]); // reset redo stack on new modification

      setDocument((current) => ({ ...current, source: nextSource }));
      await applySource(nextSource, { fit: false });

      if (currentSchema?.id) {
        setCurrentSchema((prev: any) => (prev ? { ...prev, source_dbml: nextSource } : null));
        try {
          await fetch(`/api/schemas/${currentSchema.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ source_dbml: nextSource }),
          });

          // Record auto-version checkpoint in background with real-time reactive trigger
          void recordVersionSnapshot(description, nextSource, false);
        } catch {}
      }
    },
    [document.source, applySource, currentSchema, recordVersionSnapshot]
  );

  const handleRestoreVersion = useCallback(
    async (restored: {
      source_dbml: string;
      layout_positions: any;
      pinned_tables: any;
      version_number: number;
      version_name: string | null;
    }) => {
      setDocument((current) => ({
        ...current,
        source: restored.source_dbml,
        positions: restored.layout_positions || {},
        settings: { ...current.settings, pinnedTables: restored.pinned_tables || {} },
      }));

      await applySource(restored.source_dbml, {
        positions: restored.layout_positions || {},
        settings: { ...latestDocument.current.settings, pinnedTables: restored.pinned_tables || {} },
        fit: true,
      });

      if (currentSchema) {
        setCurrentSchema((prev: any) =>
          prev
            ? {
                ...prev,
                source_dbml: restored.source_dbml,
                layout_positions: JSON.stringify(restored.layout_positions || {}),
                pinned_tables: JSON.stringify(restored.pinned_tables || {}),
              }
            : null
        );
      }

      setLatestVersion({
        number: restored.version_number,
        name: restored.version_name,
      });
      setVersionTrigger((v) => v + 1);

      setStatus(
        `Restored schema to version #${restored.version_number}${
          restored.version_name ? ` (${restored.version_name})` : ""
        }.`
      );
    },
    [applySource, currentSchema]
  );

  const handleUndo = useCallback(async () => {
    if (undoStack.length === 0) return;
    const lastEntry = undoStack[undoStack.length - 1];
    const newUndo = undoStack.slice(0, -1);

    setUndoStack(newUndo);

    if (lastEntry.type === "table_width" && lastEntry.tableWidth !== undefined) {
      const targetTableId = lastEntry.tableId;
      const currentTableWidths = latestDocument.current.settings.tableRemarksWidths || {};
      const defaultWidth = latestDocument.current.settings.remarksColumnWidth || DEFAULT_REMARKS_COL_WIDTH;
      const currentWidth = targetTableId
        ? (currentTableWidths[targetTableId] ?? defaultWidth)
        : defaultWidth;

      setRedoStack((prev) => [
        ...prev,
        {
          type: "table_width",
          tableId: targetTableId,
          tableWidth: currentWidth,
          description: lastEntry.description,
        },
      ]);
      const restoredWidth = lastEntry.tableWidth;
      const updatedWidths = targetTableId
        ? { ...currentTableWidths, [targetTableId]: restoredWidth }
        : currentTableWidths;

      setDocument((current) => ({
        ...current,
        settings: {
          ...current.settings,
          ...(targetTableId
            ? { tableRemarksWidths: updatedWidths }
            : { remarksColumnWidth: restoredWidth }),
        },
      }));
      latestDocument.current = {
        ...latestDocument.current,
        settings: {
          ...latestDocument.current.settings,
          ...(targetTableId
            ? { tableRemarksWidths: updatedWidths }
            : { remarksColumnWidth: restoredWidth }),
        },
      };
      if (targetTableId) {
        try {
          localStorage.setItem("schema:tableRemarksWidths", JSON.stringify(updatedWidths));
        } catch {}
        persistUserSettingsToDb({ tableRemarksWidths: updatedWidths });
      } else {
        try {
          localStorage.setItem("schema:remarksColumnWidth", JSON.stringify(restoredWidth));
        } catch {}
        persistUserSettingsToDb({ remarksColumnWidth: restoredWidth });
      }
      setStatus(`Undid: ${lastEntry.description}`);
      return;
    }

    if (lastEntry.type === "layout" && lastEntry.positions) {
      const currentPositions = { ...latestDocument.current.positions };
      setRedoStack((prev) => [
        ...prev,
        {
          type: "layout",
          description: lastEntry.description,
          positions: currentPositions,
        },
      ]);

      const restoredPositions = lastEntry.positions;
      setDocument((current) => ({ ...current, positions: restoredPositions }));
      latestDocument.current = { ...latestDocument.current, positions: restoredPositions };
      persistPositionsToDb(restoredPositions);
      if (lastEntry.description === "Auto layout") {
        fitDiagram();
      }
      setStatus(`Undid: ${lastEntry.description}`);
      return;
    }

    const currentSource = latestDocument.current.source;
    setRedoStack((prev) => [
      ...prev,
      {
        type: "source",
        source: currentSource,
        description: lastEntry.description,
      },
    ]);

    if (lastEntry.source !== undefined) {
      setDocument((current) => ({ ...current, source: lastEntry.source! }));
      await applySource(lastEntry.source, { fit: false });

      if (currentSchema?.id) {
        setCurrentSchema((prev: any) => (prev ? { ...prev, source_dbml: lastEntry.source } : null));
        try {
          await fetch(`/api/schemas/${currentSchema.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ source_dbml: lastEntry.source }),
          });
        } catch {}
      }
    }
    setStatus(`Undid: ${lastEntry.description}`);
  }, [undoStack, applySource, currentSchema, persistPositionsToDb, persistUserSettingsToDb, fitDiagram]);

  const handleRedo = useCallback(async () => {
    if (redoStack.length === 0) return;
    const nextEntry = redoStack[redoStack.length - 1];
    const newRedo = redoStack.slice(0, -1);

    setRedoStack(newRedo);

    if (nextEntry.type === "table_width" && nextEntry.tableWidth !== undefined) {
      const targetTableId = nextEntry.tableId;
      const currentTableWidths = latestDocument.current.settings.tableRemarksWidths || {};
      const defaultWidth = latestDocument.current.settings.remarksColumnWidth || DEFAULT_REMARKS_COL_WIDTH;
      const currentWidth = targetTableId
        ? (currentTableWidths[targetTableId] ?? defaultWidth)
        : defaultWidth;

      setUndoStack((prev) => [
        ...prev,
        {
          type: "table_width",
          tableId: targetTableId,
          tableWidth: currentWidth,
          description: nextEntry.description,
        },
      ]);
      const restoredWidth = nextEntry.tableWidth;
      const updatedWidths = targetTableId
        ? { ...currentTableWidths, [targetTableId]: restoredWidth }
        : currentTableWidths;

      setDocument((current) => ({
        ...current,
        settings: {
          ...current.settings,
          ...(targetTableId
            ? { tableRemarksWidths: updatedWidths }
            : { remarksColumnWidth: restoredWidth }),
        },
      }));
      latestDocument.current = {
        ...latestDocument.current,
        settings: {
          ...latestDocument.current.settings,
          ...(targetTableId
            ? { tableRemarksWidths: updatedWidths }
            : { remarksColumnWidth: restoredWidth }),
        },
      };
      if (targetTableId) {
        try {
          localStorage.setItem("schema:tableRemarksWidths", JSON.stringify(updatedWidths));
        } catch {}
        persistUserSettingsToDb({ tableRemarksWidths: updatedWidths });
      } else {
        try {
          localStorage.setItem("schema:remarksColumnWidth", JSON.stringify(restoredWidth));
        } catch {}
        persistUserSettingsToDb({ remarksColumnWidth: restoredWidth });
      }
      setStatus(`Redid: ${nextEntry.description}`);
      return;
    }

    if (nextEntry.type === "layout" && nextEntry.positions) {
      const currentPositions = { ...latestDocument.current.positions };
      setUndoStack((prev) => [
        ...prev,
        {
          type: "layout",
          description: nextEntry.description,
          positions: currentPositions,
        },
      ]);

      const restoredPositions = nextEntry.positions;
      setDocument((current) => ({ ...current, positions: restoredPositions }));
      latestDocument.current = { ...latestDocument.current, positions: restoredPositions };
      persistPositionsToDb(restoredPositions);
      if (nextEntry.description === "Auto layout") {
        fitDiagram();
      }
      setStatus(`Redid: ${nextEntry.description}`);
      return;
    }

    const currentSource = latestDocument.current.source;
    setUndoStack((prev) => [
      ...prev,
      {
        type: "source",
        source: currentSource,
        description: nextEntry.description,
      },
    ]);

    if (nextEntry.source !== undefined) {
      setDocument((current) => ({ ...current, source: nextEntry.source! }));
      await applySource(nextEntry.source, { fit: false });

      if (currentSchema?.id) {
        setCurrentSchema((prev: any) => (prev ? { ...prev, source_dbml: nextEntry.source } : null));
        try {
          await fetch(`/api/schemas/${currentSchema.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ source_dbml: nextEntry.source }),
          });
        } catch {}
      }
    }
    setStatus(`Redid: ${nextEntry.description}`);
  }, [redoStack, applySource, currentSchema, persistPositionsToDb, persistUserSettingsToDb, fitDiagram]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = window.document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          (activeEl as HTMLElement).isContentEditable ||
          activeEl.closest(".monaco-editor"))
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (e.shiftKey) {
          e.preventDefault();
          void handleRedo();
        } else {
          e.preventDefault();
          void handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        void handleRedo();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUndo, handleRedo]);

  const changeTableColor = useCallback(
    async (tableId: string, newColor: string) => {
      const table = schema.tables.find((t) => t.id === tableId);
      if (!table) return;

      const schemaKey = currentSchema?.id || document.name;
      setUserPreferences((prev) => {
        const existingSchemaColors = { ...(prev.table_colors[schemaKey] || {}) };
        existingSchemaColors[table.name] = newColor;
        existingSchemaColors[table.id] = newColor;
        const nextMap = {
          ...prev.table_colors,
          [schemaKey]: existingSchemaColors,
        };
        userPreferencesRef.current = { ...prev, table_colors: nextMap };
        return {
          ...prev,
          table_colors: nextMap,
        };
      });

      setSchema((prev) => ({
        ...prev,
        tables: prev.tables.map((t) => (t.id === tableId ? { ...t, color: newColor } : t)),
      }));

      void fetch("/api/user-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUser?.id,
          table_colors: {
            [schemaKey]: {
              [table.name]: newColor,
              [table.id]: newColor,
            },
          },
        }),
      });

      setStatus(`Updated personal header color for ${table.name} to ${newColor.toUpperCase()}.`);
    },
    [schema.tables, currentSchema?.id, document.name, currentUser?.id]
  );

  const resetTableColorPreference = useCallback(
    (tableId: string) => {
      const table = schema.tables.find((t) => t.id === tableId);
      if (!table) return;

      const schemaKey = currentSchema?.id || document.name;

      let baselineColor = "#c5d8d1";
      try {
        const parsed = parseDbml(document.source);
        const baseTable = parsed.tables.find((t) => t.name.toLowerCase() === table.name.toLowerCase());
        if (baseTable && baseTable.color) baselineColor = baseTable.color;
      } catch {}

      setUserPreferences((prev) => {
        const existingSchemaColors = { ...(prev.table_colors[schemaKey] || {}) };
        delete existingSchemaColors[table.name];
        delete existingSchemaColors[table.id];
        const nextMap = {
          ...prev.table_colors,
          [schemaKey]: existingSchemaColors,
        };
        userPreferencesRef.current = { ...prev, table_colors: nextMap };
        return {
          ...prev,
          table_colors: nextMap,
        };
      });

      setSchema((prev) => ({
        ...prev,
        tables: prev.tables.map((t) => (t.id === tableId ? { ...t, color: baselineColor } : t)),
      }));

      void fetch("/api/user-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUser?.id,
          table_colors: {
            [schemaKey]: {
              [table.name]: "",
              [table.id]: "",
            },
          },
        }),
      });

      setStatus(`Restored ${table.name} to schema baseline color.`);
    },
    [schema.tables, currentSchema?.id, document.name, document.source, currentUser?.id]
  );

  const commitTableColorToDbml = useCallback(
    async (tableId: string, color: string) => {
      const table = schema.tables.find((t) => t.id === tableId);
      if (!table) return;

      const nextSource = updateTableHeaderColor(document.source, table.name, color);
      await mutateSource(nextSource, `Set ${table.name} header color to ${color.toUpperCase()} in schema DBML`);

      resetTableColorPreference(tableId);
      setStatus(`Published ${table.name} header color (${color.toUpperCase()}) to schema DBML for all users.`);
    },
    [schema.tables, document.source, mutateSource, resetTableColorPreference]
  );

  const randomizeAllTableColors = useCallback(async () => {
    if (!schema.tables || schema.tables.length === 0) return;

    const schemaKey = currentSchema?.id || document.name;
    const tableNames = schema.tables.map((t) => t.name);
    const generatedColors = generateRandomizedTableColors(tableNames);

    const colorPrefMap: Record<string, string> = {};
    schema.tables.forEach((t) => {
      const assignedColor = generatedColors[t.name] || getRandomHeaderColor();
      colorPrefMap[t.name] = assignedColor;
      colorPrefMap[t.id] = assignedColor;
    });

    // 1. Update in-memory user preferences state & ref
    setUserPreferences((prev) => {
      const existingSchemaColors = { ...(prev.table_colors[schemaKey] || {}) };
      const nextMap = {
        ...prev.table_colors,
        [schemaKey]: {
          ...existingSchemaColors,
          ...colorPrefMap,
        },
      };
      userPreferencesRef.current = { ...prev, table_colors: nextMap };
      return {
        ...prev,
        table_colors: nextMap,
      };
    });

    // 2. Update visual schema tables in-memory
    setSchema((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => {
        const newColor = colorPrefMap[t.name] || t.color;
        return { ...t, color: newColor };
      }),
    }));

    // 3. Persist to SQLite user_preferences
    void fetch("/api/user-preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: currentUser?.id,
        table_colors: {
          [schemaKey]: colorPrefMap,
        },
      }),
    });

    // 4. Update the DBML source so randomized colors also persist in the canonical schema & export
    try {
      let updatedSource = document.source;
      for (const t of schema.tables) {
        const col = colorPrefMap[t.name];
        if (col) {
          updatedSource = updateTableHeaderColor(updatedSource, t.name, col);
        }
      }
      if (updatedSource !== document.source) {
        await mutateSource(updatedSource, "Randomized table header colors across schema");
      }
    } catch (err) {
      console.error("Failed to update DBML source for randomized colors:", err);
    }

    setStatus(`Randomized header colors for ${schema.tables.length} tables (persisted).`);
  }, [schema.tables, currentSchema?.id, document.name, document.source, currentUser?.id, mutateSource]);

  const handleAddField = useCallback(
    async (tableId: string, fieldData: FieldInput) => {
      const table = schema.tables.find((t) => t.id === tableId);
      if (!table) return;
      try {
        const nextSource = addFieldToTable(document.source, table.name, fieldData);
        await mutateSource(nextSource, `Added field "${fieldData.name}" to "${table.name}"`);
        setSelectedTable(tableId);
        setSelectedField(fieldData.name);
        setIsAddingField(false);
        setStatus(`Added field "${fieldData.name}" to "${table.name}".`);
      } catch (err: any) {
        setStatus(`Failed to add field: ${err.message}`);
      }
    },
    [schema.tables, document.source, mutateSource]
  );

  const handleUpdateField = useCallback(
    async (tableId: string, oldFieldName: string, fieldData: FieldInput) => {
      const table = schema.tables.find((t) => t.id === tableId);
      if (!table) return;
      try {
        const nextSource = updateFieldInTable(document.source, table.name, oldFieldName, fieldData);
        await mutateSource(nextSource, `Updated field "${fieldData.name}" in "${table.name}"`);
        setSelectedTable(tableId);
        setSelectedField(fieldData.name);
        setStatus(`Updated field "${fieldData.name}" in "${table.name}".`);
      } catch (err: any) {
        setStatus(`Failed to update field: ${err.message}`);
      }
    },
    [schema.tables, document.source, mutateSource]
  );

  const handleDeleteField = useCallback(
    async (tableId: string, fieldName: string) => {
      const table = schema.tables.find((t) => t.id === tableId);
      if (!table) return;
      try {
        const nextSource = deleteFieldFromTable(document.source, table.name, fieldName);
        await mutateSource(nextSource, `Deleted field "${fieldName}" from "${table.name}"`);
        setSelectedTable(tableId);
        setSelectedField(null);
        setStatus(`Deleted field "${fieldName}" from "${table.name}".`);
      } catch (err: any) {
        setStatus(`Failed to delete field: ${err.message}`);
      }
    },
    [schema.tables, document.source, mutateSource]
  );

  const handleAddTable = useCallback(
    async (tableInput: TableInput) => {
      try {
        const nextSource = addTableToSchema(document.source, tableInput);
        await mutateSource(nextSource, `Created table "${tableInput.name}"`);
        setShowAddTableModal(false);
        setStatus(`Created table "${tableInput.name}".`);
        setTimeout(() => {
          try {
            const parsed = parseDbml(nextSource);
            const newTable = parsed.tables.find(
              (t) => t.name.toLowerCase() === tableInput.name.toLowerCase()
            );
            if (newTable) {
              setSelectedTable(newTable.id);
              setSelectedField(null);
              setSelectedRelation(null);
              setShowDetails(true);
            }
          } catch {}
        }, 50);
      } catch (err: any) {
        setStatus(`Failed to create table: ${err.message}`);
      }
    },
    [document.source, mutateSource]
  );

  const handleDeleteTable = useCallback(
    async (tableId: string, skipConfirm = false) => {
      const table = schema.tables.find(
        (t) => t.id === tableId || t.name.toLowerCase() === tableId.toLowerCase()
      );
      if (!table) return;

      const executeDelete = async () => {
        try {
          const nextSource = deleteTableFromSchema(document.source, table.name);
          await mutateSource(nextSource, `Deleted table "${table.name}"`);
          setSelectedTable(null);
          setSelectedField(null);
          setSelectedRelation(null);
          setShowDetails(false);
          setStatus(`Deleted table "${table.name}".`);
        } catch (err: any) {
          setStatus(`Failed to delete table: ${err.message}`);
        }
      };

      if (skipConfirm) {
        await executeDelete();
        return;
      }

      setConfirmDialogConfig({
        isOpen: true,
        title: "Delete Table",
        message: `Are you sure you want to delete table "${table.name}"? All ${table.fields.length} field(s) and any connected relationships will be permanently removed from DBML.`,
        confirmLabel: "Delete Table",
        variant: "danger",
        onConfirm: async () => {
          setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false }));
          await executeDelete();
        },
        onCancel: () => {
          setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false }));
        },
      });
    },
    [schema.tables, document.source, mutateSource]
  );

  const handleDeleteRelation = useCallback(
    async (relation: SchemaRelation) => {
      const sourceTable = schema.tables.find(
        (t) => t.id === relation.source.tableId || t.name.toLowerCase() === relation.source.tableId.toLowerCase()
      );
      const targetTable = schema.tables.find(
        (t) => t.id === relation.target.tableId || t.name.toLowerCase() === relation.target.tableId.toLowerCase()
      );
      const sourceName = sourceTable ? sourceTable.name : (relation.source.tableId.split("::")[1] || relation.source.tableId);
      const targetName = targetTable ? targetTable.name : (relation.target.tableId.split("::")[1] || relation.target.tableId);
      const sourceField = relation.source.fieldNames[0];
      const targetField = relation.target.fieldNames[0];
      if (!sourceName || !targetName || !sourceField || !targetField) return;

      try {
        const nextSource = deleteRelationshipFromSchema(
          document.source,
          sourceName,
          sourceField,
          targetName,
          targetField
        );
        await mutateSource(
          nextSource,
          `Disconnected relationship ${sourceName}.${sourceField} → ${targetName}.${targetField}`
        );
        setSelectedRelation(null);
        setStatus(`Disconnected relationship between ${sourceName} and ${targetName}.`);
      } catch (err: any) {
        setStatus(`Failed to disconnect relationship: ${err.message}`);
      }
    },
    [schema.tables, document.source, mutateSource]
  );

  const handleReconnectRelation = useCallback(
    async (
      relation: SchemaRelation,
      newParams: {
        sourceTable: string;
        sourceField: string;
        targetTable: string;
        targetField: string;
        type: ">" | "<" | "-" | "<>";
      }
    ) => {
      const oldSourceTable = schema.tables.find(
        (t) => t.id === relation.source.tableId || t.name.toLowerCase() === relation.source.tableId.toLowerCase()
      );
      const oldTargetTable = schema.tables.find(
        (t) => t.id === relation.target.tableId || t.name.toLowerCase() === relation.target.tableId.toLowerCase()
      );
      const oldSourceName = oldSourceTable ? oldSourceTable.name : (relation.source.tableId.split("::")[1] || relation.source.tableId);
      const oldTargetName = oldTargetTable ? oldTargetTable.name : (relation.target.tableId.split("::")[1] || relation.target.tableId);
      const oldSourceField = relation.source.fieldNames[0];
      const oldTargetField = relation.target.fieldNames[0];

      try {
        const nextSource = reconnectRelationshipInSchema(
          document.source,
          {
            sourceTable: oldSourceName,
            sourceField: oldSourceField,
            targetTable: oldTargetName,
            targetField: oldTargetField,
          },
          newParams
        );
        await mutateSource(
          nextSource,
          `Reconnected relationship to ${newParams.targetTable}.${newParams.targetField}`
        );
        setSelectedRelation(null);
        setStatus(`Reconnected relationship to ${newParams.targetTable}.${newParams.targetField}.`);
      } catch (err: any) {
        setStatus(`Failed to reconnect relationship: ${err.message}`);
      }
    },
    [schema.tables, document.source, mutateSource]
  );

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

    const executeImport = async () => {
      try {
        const source = await file.text();
        const effectiveName = currentSchema?.name || file.name;
        setDocument((current) => ({ ...current, source, name: effectiveName }));
        await applySource(source, { name: effectiveName, positions: {}, fit: true });
        if (currentSchema?.id) {
          setCurrentSchema((prev: any) => (prev ? { ...prev, source_dbml: source } : null));
          await fetch(`/api/schemas/${currentSchema.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ source_dbml: source }),
          });
          void recordVersionSnapshot(`Imported ${file.name}`, source, false);
        }
      } catch {
        setStatus("Couldn’t open that file. Please try again.");
      }
    };

    if (dirty) {
      setConfirmDialogConfig({
        isOpen: true,
        title: "Replace Changes",
        message: "You have unapplied DBML changes. Replace them with the selected file?",
        confirmLabel: "Replace",
        variant: "warning",
        onConfirm: () => {
          setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false }));
          executeImport();
        },
        onCancel: () => {
          setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false }));
        },
      });
      return;
    }

    await executeImport();
  }

  function downloadSource() {
    const url = URL.createObjectURL(new Blob([document.source], { type: "text/plain;charset=utf-8" }));
    const link = window.document.createElement("a");
    link.href = url; link.download = document.name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Downloaded ${document.name}${dirty ? " with your unapplied edits" : ""}.`);
  }

  function loadExample() {
    const executeLoadExample = () => {
      setDocument((current) => ({ ...current, source: SAMPLE_SOURCE, name: SAMPLE_NAME }));
      void applySource(SAMPLE_SOURCE, { name: SAMPLE_NAME, positions: {}, fit: true });
      helpDialog.current?.close();
    };

    if (document.source !== SAMPLE_SOURCE) {
      setConfirmDialogConfig({
        isOpen: true,
        title: "Load Example Workspace",
        message: "Replace current workspace with the example? Download your DBML first if you want to keep it.",
        confirmLabel: "Load Example",
        variant: "warning",
        onConfirm: () => {
          setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false }));
          executeLoadExample();
        },
        onCancel: () => {
          setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false }));
        },
      });
      return;
    }

    executeLoadExample();
  }


  const fetchSchemas = useCallback(() => {
    fetch("/api/schemas")
      .then((r) => {
        if (!r.ok) {
          if (r.status === 401) {
            setAvailableSchemas([]);
            setShowAuthModal(true);
          }
          return [];
        }
        return r.json();
      })
      .then((data) => {
        if (Array.isArray(data)) setAvailableSchemas(data);
        else setAvailableSchemas([]);
      })
      .catch(() => setAvailableSchemas([]));
  }, []);

  const handleLogout = useCallback(() => {
    setCurrentUser(null);
    setAvailableSchemas([]);
    setCurrentSchema(null);
    setShowAuthModal(true);
    let canonicalPositions: Positions = {};
    if (currentSchema?.layout_positions) {
      try {
        canonicalPositions = typeof currentSchema.layout_positions === "string"
          ? JSON.parse(currentSchema.layout_positions)
          : currentSchema.layout_positions;
      } catch {}
    }
    setUserPreferences({
      settings: {},
      table_colors: {},
      layout_positions: {},
    });
    userPreferencesRef.current = {
      settings: {},
      table_colors: {},
      layout_positions: {},
    };
    setDocument((doc) => ({
      ...doc,
      settings: { ...DEFAULT_SETTINGS },
      ...(Object.keys(canonicalPositions).length > 0 ? { positions: canonicalPositions } : {}),
    }));
    if (Object.keys(canonicalPositions).length > 0) {
      latestDocument.current.positions = canonicalPositions;
    }
    setStatus("Signed out successfully.");
  }, [currentSchema?.layout_positions]);

  const handleAuthSuccess = useCallback((user: any) => {
    setCurrentUser(user);
    setShowAuthModal(false);
    if (user) {
      loadUserPreferences(user.id);
      fetchSchemas();
      setStatus(`Signed in as ${user.name}`);
      setViewMode("dashboard");
      setDashboardTab("schemas");
      try {
        localStorage.setItem("schema:viewMode", "dashboard");
      } catch {}
      try {
        const channel = new BroadcastChannel("schema_user_channel");
        channel.postMessage({ type: "USER_LOGGED_IN", user });
        channel.close();
      } catch {}
    }
  }, [fetchSchemas, loadUserPreferences]);

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((data) => {
        const user = data.user || null;
        setCurrentUser(user);
        setAuthChecked(true);
        if (user) {
          loadUserPreferences(user.id);
          fetchSchemas();
        } else {
          setAvailableSchemas([]);
          setShowAuthModal(true);
        }
      })
      .catch(() => {
        setCurrentUser(null);
        setAuthChecked(true);
        setAvailableSchemas([]);
        setShowAuthModal(true);
      });

    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      const bc = new BroadcastChannel("schema_user_channel");
      bc.onmessage = (event) => {
        if ((event.data?.type === "USER_CHANGED" || event.data?.type === "USER_LOGGED_IN") && event.data?.user) {
          setCurrentUser(event.data.user);
          loadUserPreferences(event.data.user.id);
          fetchSchemas();
        } else if (event.data?.type === "USER_LOGGED_OUT") {
          setCurrentUser(null);
          setAvailableSchemas([]);
          setShowAuthModal(true);
        }
      };
      return () => {
        bc.close();
      };
    }
  }, [fetchSchemas, loadUserPreferences]);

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

  const handleRemarkChange = useCallback(
    async (targetType: "table" | "field", targetName: string, text: string) => {
      const cleanText = text.trim();
      setRemarks((prev) => {
        const next = { ...prev };
        if (cleanText) {
          next[targetName] = cleanText;
        } else {
          delete next[targetName];
        }
        return next;
      });

      const schemaKey = currentSchema?.id || document.name;
      try {
        const stored = JSON.parse(localStorage.getItem(`schema:remarks:${schemaKey}`) || "{}");
        if (cleanText) {
          stored[targetName] = cleanText;
        } else {
          delete stored[targetName];
        }
        localStorage.setItem(`schema:remarks:${schemaKey}`, JSON.stringify(stored));
      } catch {}

      if (currentSchema?.id) {
        try {
          await fetch(`/api/schemas/${currentSchema.id}/remarks`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ targetType, targetName, remarkText: cleanText }),
          });
        } catch (err) {
          console.error("Failed to persist remark to server:", err);
        }
      }
    },
    [currentSchema?.id, document.name]
  );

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

  const toolbarRightItems = useMemo(() => {
    const items: React.ReactNode[] = [];

    if (schema.tables.length > 0) {
      items.push(
        <button
          key="lock-all"
          className={`button small ${schema.tables.every((t) => document.settings.pinnedTables?.[t.id]) ? "details-toggle active" : "ghost"}`}
          onClick={toggleLockAll}
          title={schema.tables.every((t) => document.settings.pinnedTables?.[t.id]) ? "All tables are locked (click to unlock all)" : "Lock all table positions"}
          aria-pressed={Boolean(schema.tables.every((t) => document.settings.pinnedTables?.[t.id]))}
        >
          {schema.tables.every((t) => document.settings.pinnedTables?.[t.id]) ? <Lock size={15} /> : <Unlock size={15} />}
          <span className="toolbar-button-label">{schema.tables.every((t) => document.settings.pinnedTables?.[t.id]) ? "Locked" : "Lock all"}</span>
        </button>
      );
      items.push(
        <button
          key="hide-unlinked"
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
      );
      items.push(
        <button
          key="table-view"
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
      );
      items.push(
        <button
          key="remarks-column"
          className={`button small ${document.settings.showRemarksColumn ? "details-toggle active" : "ghost"}`}
          onClick={toggleRemarksColumn}
          aria-pressed={Boolean(document.settings.showRemarksColumn)}
          title={
            document.settings.showRemarksColumn
              ? "Remarks (notes) column visible (click to hide)"
              : "Show remarks (notes) column in tables"
          }
        >
          <MessageSquareText size={15} />
          <span className="toolbar-button-label">Remarks</span>
        </button>
      );
    }

    items.push(
      <button
        key="details"
        className={`button small ${showDetails ? "details-toggle active" : "ghost"}`}
        onClick={toggleDetails}
        aria-pressed={showDetails}
        title={showDetails ? "Table & field details enabled (click to disable)" : "Table & field details disabled (click to enable)"}
      >
        {showDetails ? <Eye size={15} /> : <EyeOff size={15} />}
        <span className="toolbar-button-label">Details</span>
      </button>
    );

    items.push(
      <button
        key="auto-layout"
        className="button ghost small"
        onClick={() => {
          const previousPositions = { ...latestDocument.current.positions };
          const newPositions = layoutSchema(
            schema,
            document.settings.showNotes,
            document.settings.pinnedTables,
            document.positions,
            document.settings.showRemarksColumn,
            document.settings.remarksColumnWidth ?? document.settings.remarksTableWidth,
            document.settings.tableRemarksWidths,
            document.settings.tableDisplayMode ?? "all",
            remarks
          );
          setUndoStack((prev) => [
            ...prev.slice(-49),
            {
              type: "layout",
              description: "Auto layout",
              positions: previousPositions,
            },
          ]);
          setRedoStack([]);
          setDocument((current) => ({
            ...current,
            positions: newPositions,
          }));
          latestDocument.current = { ...latestDocument.current, positions: newPositions };
          persistPositionsToDb(newPositions);
          fitDiagram();
          setStatus("Tables arranged automatically (preserving pinned tables).");
        }}
        disabled={busy || !schema.tables.length}
        title="Arrange tables automatically (pinned tables stay in place)"
      >
        <LayoutGrid size={15} />
        <span className="toolbar-button-label">Auto layout</span>
      </button>
    );

    if (schema.tables.length > 0) {
      items.push(
        <button
          key="randomize-colors"
          className="button ghost small"
          onClick={() => void randomizeAllTableColors()}
          disabled={busy}
          title="Randomize table header colors across schema (persisted)"
        >
          <Shuffle size={15} />
          <span className="toolbar-button-label">Randomize colors</span>
        </button>
      );
    }

    items.push(
      <button
        key="editor"
        className={`button small ${showEditor ? "editor-toggle active" : "ghost"}`}
        onClick={() => setShowEditor(!showEditor)}
        aria-pressed={showEditor}
      >
        <Code2 size={16} />
        <span className="toolbar-button-label">DBML editor</span>
        {dirty && <i className="unsaved-dot" />}
      </button>
    );

    items.push(
      <button
        key="history"
        className="button small ghost"
        onClick={() => handleOpenHistory()}
        title="Version history & backups"
        aria-label="Version history"
      >
        <History size={15} />
        <span className="toolbar-button-label">History</span>
      </button>
    );

    items.push(
      <button
        key="settings"
        className="button small ghost"
        onClick={() => settingsDialog.current?.showModal()}
        title="Viewer settings"
        aria-label="Viewer settings"
      >
        <SlidersHorizontal size={15} />
        <span className="toolbar-button-label">Settings</span>
      </button>
    );

    return items;
  }, [
    schema,
    document.settings.pinnedTables,
    document.settings.hideUnlinked,
    document.settings.tableDisplayMode,
    document.settings.showRemarksColumn,
    document.settings.remarksColumnWidth,
    document.settings.tableRemarksWidths,
    toggleRemarksColumn,
    toggleLockAll,
    toggleHideUnlinked,
    unlinkedCount,
    cycleDisplayMode,
    showDetails,
    toggleDetails,
    busy,
    fitDiagram,
    showEditor,
    dirty,
    remarks,
    randomizeAllTableColors,
  ]);

  // AI GUARD / DO NOT MODIFY: The right-side toolbar is strictly limited to 4 items per page
  // to preserve clean layout and prevent toolbar button wrapping/overflow. Do not increase this value.
  const TOOLBAR_PAGE_SIZE = 4;
  const totalToolbarPages = Math.ceil(toolbarRightItems.length / TOOLBAR_PAGE_SIZE);
  const currentToolbarPage = Math.min(toolbarPage, Math.max(0, totalToolbarPages - 1));
  const visibleToolbarItems = toolbarRightItems.slice(
    currentToolbarPage * TOOLBAR_PAGE_SIZE,
    (currentToolbarPage + 1) * TOOLBAR_PAGE_SIZE
  );

  return <div className="workspace" onDragEnter={(event) => { if (!event.dataTransfer.types.includes("Files")) return; event.preventDefault(); dragDepth.current++; setDraggingFile(true); }} onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }} onDragLeave={(event) => { event.preventDefault(); dragDepth.current--; if (dragDepth.current <= 0) setDraggingFile(false); }} onDrop={(event) => { event.preventDefault(); dragDepth.current = 0; setDraggingFile(false); void importFile(event.dataTransfer.files[0]); }}>
    <a className="skip-link" href="#diagram-workspace">Skip to diagram</a>
    <TopNav
      currentDocumentName={document.name.replace(/\.dbml$/i, "")}
      onSchemaSelect={loadSchemaById}
      storageWarning={storageWarning}
      onHomeClick={() => {
        fetchSchemas();
        setDashboardTab("schemas");
        setViewMode("dashboard");
        try {
          localStorage.setItem("schema:viewMode", "dashboard");
          localStorage.setItem("schema:dashboardTab", "schemas");
        } catch {}
      }}
      onPullRequestsClick={() => {
        if (!currentUser) {
          setAuthModalPrompt("Please sign in to view and manage pull requests.");
          setShowAuthModal(true);
          return;
        }
        fetchSchemas();
        setDashboardTab("prs");
        setViewMode("dashboard");
        try {
          localStorage.setItem("schema:viewMode", "dashboard");
          localStorage.setItem("schema:dashboardTab", "prs");
        } catch {}
      }}
      onDiagramClick={() => {
        setViewMode("diagram");
        try { localStorage.setItem("schema:viewMode", "diagram"); } catch {}
      }}
      onDictionaryClick={() => {
        setViewMode("dictionary");
        try { localStorage.setItem("schema:viewMode", "dictionary"); } catch {}
      }}
      onCatalogClick={() => {
        setViewMode("catalog");
        try { localStorage.setItem("schema:viewMode", "catalog"); } catch {}
      }}
      viewMode={viewMode}
      latestVersion={latestVersion}
      isSavingVersion={isSavingVersion}
      onOpenHistory={() => handleOpenHistory()}
      currentUser={currentUser}
      onUserChange={(newUser) => {
        if (currentUser?.id === newUser?.id) return;
        setCurrentUser(newUser);
        if (newUser) {
          loadUserPreferences(newUser.id);
          fetchSchemas();
        }
      }}
      onOpenAuth={() => {
        setAuthModalPrompt(undefined);
        setShowAuthModal(true);
      }}
      onLogout={handleLogout}
      onOpenSettings={() => settingsDialog.current?.showModal()}
      onOpenAccountSettings={(tab) => {
        setAccountSettingsTab(tab || "profile");
        setShowAccountSettingsModal(true);
      }}
      onOpenChangePassword={() => {
        setAccountSettingsTab("security");
        setShowAccountSettingsModal(true);
      }}
      onOpenEditUsername={() => {
        setAccountSettingsTab("profile");
        setShowAccountSettingsModal(true);
      }}
      onOpenAdminUsers={() => setShowAdminUsersModal(true)}
      onOpenReviewPr={(prId) => {
        setActiveReviewPrId(prId);
        workspaceReviewPrRef.current?.showModal();
      }}
    />

    {!currentUser && authChecked ? (
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 20px",
          background: "var(--surface)",
          color: "var(--text)",
          textAlign: "center",
          minHeight: "calc(100vh - 48px)",
        }}
      >
        <div
          style={{
            width: "56px",
            height: "56px",
            borderRadius: "16px",
            background: "var(--accent-subtle)",
            color: "var(--accent-strong)",
            display: "grid",
            placeItems: "center",
            marginBottom: "16px",
          }}
        >
          <Lock size={26} />
        </div>
        <h2 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 8px 0", letterSpacing: "-0.4px" }}>
          Authentication Required
        </h2>
        <p style={{ maxWidth: "420px", fontSize: "13px", color: "var(--muted)", margin: "0 0 20px 0", lineHeight: 1.5 }}>
          Sign in to access the schema database, source of truth models, and collaborative diagrams.
        </p>
        <button
          type="button"
          className="button primary"
          onClick={() => setShowAuthModal(true)}
          style={{ padding: "10px 22px", fontSize: "13px", fontWeight: 600 }}
        >
          Sign In
        </button>
      </div>
    ) : viewMode === "dashboard" ? (
      <Dashboard
        schemas={availableSchemas}
        onSelectSchema={loadSchemaById}
        onSchemaForked={fetchSchemas}
        currentUser={currentUser}
        initialTab={dashboardTab}
        onTabChange={(tab) => {
          setDashboardTab(tab);
          try {
            localStorage.setItem("schema:dashboardTab", tab);
          } catch {}
        }}
        onRequireAuth={(prompt) => {
          setAuthModalPrompt(prompt);
          setShowAuthModal(true);
        }}
      />
    ) : viewMode === "dictionary" ? (
      <DataDictionary
        schema={schema}
        schemaName={currentSchema?.name || document.name.replace(/\.dbml$/i, "")}
        onNavigateToTable={handleNavigateFromDictionary}
      />
    ) : viewMode === "catalog" ? (
      <CatalogView
        currentUser={currentUser}
        currentSchemaId={currentSchema?.id}
        onNavigateToTable={handleNavigateFromDictionary}
      />
    ) : (
      <main className={`workspace-body ${showExplorer ? "" : "explorer-hidden"} ${showEditor && editorMode === "docked" ? "editor-open" : ""} ${mobileExplorer ? "mobile-explorer-open" : ""}`}>
        {showExplorer && <Explorer schema={schema} selectedTable={selectedTable} selectedField={selectedField} selectedRelation={selectedRelation} onNavigate={navigate} onInspect={inspect} onRelationSelect={selectRelation} onClear={clearSelection} onClose={() => setMobileExplorer(false)} onAddTable={() => setShowAddTableModal(true)} onDeleteTable={handleDeleteTable} />}
        <section className="main-panel" id="diagram-workspace" tabIndex={-1}>
          {showExplorer && (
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
                {currentSchema?.is_source_of_truth === 0 && Boolean(currentSchema?.forked_from_id) && (
                  <button
                    className="button button-pr"
                    onClick={() => {
                      if (!prDialog.current?.open) {
                        prDialog.current?.showModal();
                      }
                    }}
                    title="Submit Pull Request to Canonical Schema"
                  >
                    <GitPullRequest size={14} />
                    <span className="button-label">Submit PR</span>
                    <span className="pr-badge">Fork</span>
                  </button>
                )}
                {currentSchema?.is_source_of_truth === 0 && !currentSchema?.forked_from_id && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "6px 11px",
                      borderRadius: "7px",
                      fontSize: "12px",
                      fontWeight: 600,
                      background: "var(--accent-subtle)",
                      color: "var(--accent-strong)",
                      border: "1px solid var(--border)",
                    }}
                    title="This is your private local schema and is not shared with other users."
                  >
                    <Lock size={13} />
                    <span>Private · Not Shared</span>
                  </span>
                )}
                <button className="button secondary" onClick={downloadSource}><ArrowDownToLine size={15} /><span className="button-label">Export</span></button>
                <button className="button primary" onClick={() => fileInput.current?.click()} disabled={busy}><Upload size={15} /><span className="button-label">Import DBML</span></button>
              </div>
            </div>
          )}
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
                <div className="undo-redo-group">
                  <button
                    className="button small ghost icon-only-btn"
                    onClick={() => void handleUndo()}
                    disabled={undoStack.length === 0}
                    title={undoStack.length > 0 ? `Undo: ${undoStack[undoStack.length - 1].description} (Ctrl+Z)` : "Undo (Ctrl+Z)"}
                    aria-label="Undo"
                  >
                    <Undo2 size={15} />
                  </button>
                  <button
                    className="button small ghost icon-only-btn"
                    onClick={() => void handleRedo()}
                    disabled={redoStack.length === 0}
                    title={redoStack.length > 0 ? `Redo: ${redoStack[redoStack.length - 1].description} (Ctrl+Y)` : "Redo (Ctrl+Y)"}
                    aria-label="Redo"
                  >
                    <Redo2 size={15} />
                  </button>
                </div>
                <span className="toolbar-separator" />
                <div className="paginated-toolbar-tools">
                  {currentToolbarPage > 0 && (
                    <button
                      className="button small ghost icon-only-btn toolbar-nav-btn prev"
                      onClick={() => setToolbarPage((p) => Math.max(0, p - 1))}
                      title={`Previous tools (Page ${currentToolbarPage} of ${totalToolbarPages})`}
                      aria-label="Previous tools"
                    >
                      <ChevronLeft size={15} />
                    </button>
                  )}
                  <div className="toolbar-page-items">
                    {visibleToolbarItems}
                  </div>
                  {currentToolbarPage < totalToolbarPages - 1 && (
                    <button
                      className="button small ghost icon-only-btn toolbar-nav-btn next"
                      onClick={() => setToolbarPage((p) => Math.min(totalToolbarPages - 1, p + 1))}
                      title={`Next tools (Page ${currentToolbarPage + 2} of ${totalToolbarPages})`}
                      aria-label="Next tools"
                    >
                      <ChevronRight size={15} />
                    </button>
                  )}
                  {totalToolbarPages > 1 && (() => {
                    let visiblePages: number[];
                    if (totalToolbarPages <= 3) {
                      visiblePages = Array.from({ length: totalToolbarPages }, (_, i) => i);
                    } else if (currentToolbarPage === 0) {
                      visiblePages = [0, 1, 2];
                    } else if (currentToolbarPage === totalToolbarPages - 1) {
                      visiblePages = [totalToolbarPages - 3, totalToolbarPages - 2, totalToolbarPages - 1];
                    } else {
                      visiblePages = [currentToolbarPage - 1, currentToolbarPage, currentToolbarPage + 1];
                    }

                    return (
                      <div className="toolbar-pagination-dots" title={`Page ${currentToolbarPage + 1} of ${totalToolbarPages}`}>
                        {visiblePages.map((pageIdx) => (
                          <span
                            key={pageIdx}
                            className={`toolbar-dot ${pageIdx === currentToolbarPage ? "active" : ""}`}
                            onClick={() => setToolbarPage(pageIdx)}
                            title={`Jump to page ${pageIdx + 1} of ${totalToolbarPages}`}
                          />
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
            <div className="canvas-and-editor">
              {showEditor && <SourceEditor source={document.source} name={document.name} dirty={dirty} busy={busy} error={error} initialMode={editorMode} onModeChange={setEditorMode} onChange={(source) => setDocument((current) => ({ ...current, source }))} onApply={async () => { 
                const previousSource = document.appliedSource;
                if (previousSource !== document.source) {
                  setUndoStack((prev) => [...prev.slice(-49), { type: "source", source: previousSource, description: "Applied DBML editor changes" }]);
                  setRedoStack([]);
                }
                await applySource(document.source, { fit: schema.tables.length === 0 }); 
                if (currentSchema?.id) {
                  setCurrentSchema((prev: any) => (prev ? { ...prev, source_dbml: document.source } : null));
                  try {
                    const res = await fetch(`/api/schemas/${currentSchema.id}`, { 
                      method: "PATCH", 
                      headers: { "Content-Type": "application/json" }, 
                      body: JSON.stringify({ source_dbml: document.source }) 
                    });
                    if (!res.ok) {
                      const errText = await res.text();
                      console.error("Failed to save DBML to schema", errText);
                      let errMsg = "Could not save DBML to server";
                      try {
                        const parsed = JSON.parse(errText);
                        if (parsed.error) errMsg = parsed.error;
                      } catch {}
                      setStatus(errMsg);
                    } else {
                      // Record version for DBML editor apply with real-time update
                      void recordVersionSnapshot("Applied DBML editor changes", document.source, false);
                    }
                  } catch (err) {
                    console.error("Error saving DBML:", err);
                    setStatus("Error saving DBML to server");
                  }
                }
              }} onClose={() => setShowEditor(false)} />}
              <div className="diagram-canvas">
                <ReactFlowProvider><Diagram schema={schema} positions={document.positions} settings={document.settings} selectedTable={selectedTable} selectedField={selectedField} selectedRelation={selectedRelation} onPositionsChange={changePositions} onNodeDragStart={handleNodeDragStart} onNodeDragStop={handleNodeDragStop} onInspect={inspect} onRelationSelect={selectRelation} onNavigate={navigate} onInit={initializeDiagram} onClearSelection={clearSelection} onSettingsChange={changeSettings} onTogglePin={togglePinTable} onStartAddField={handleStartAddField} onDeleteTable={handleDeleteTable} onResizeRemarksColumn={handleResizeRemarksColumn} onRemarkChange={handleRemarkChange} showDetails={showDetails} remarks={remarks} /></ReactFlowProvider>
                {busy && <div className="canvas-loading"><LoaderCircle size={19} className="spin" />{ready ? "Reading your DBML…" : "Opening your workspace…"}</div>}
                {!selectedTable && !selectedRelation && (
                  <div className="canvas-legend">
                    <span><KeyRoundIcon /> Primary key</span>
                    <span><Link2 size={11} className="legend-fk-icon" /> Foreign key</span>
                    <span><span className="legend-required">*</span> Required</span>
                  </div>
                )}
                {showDetails && (selectedTable || selectedRelation) && (
                  <DetailsCard
                    schema={schema}
                    selectedTable={selectedTable}
                    selectedField={selectedField}
                    selectedRelation={selectedRelation}
                    position={detailsPosition}
                    onPositionChange={setDetailsPosition}
                    onNavigate={navigate}
                    onInspect={inspect}
                    onClear={clearSelection}
                    onTableColorChange={changeTableColor}
                    isPersonalColor={
                      selectedTable
                        ? Boolean(
                            userPreferences.table_colors?.[currentSchema?.id || document.name]?.[
                              schema.tables.find((t) => t.id === selectedTable)?.name || ""
                            ] ||
                            userPreferences.table_colors?.[currentSchema?.id || document.name]?.[selectedTable]
                          )
                        : false
                    }
                    onResetTableColor={resetTableColorPreference}
                    onCommitTableColorToDbml={commitTableColorToDbml}
                    onRandomizeAllColors={randomizeAllTableColors}
                    remarks={remarks}
                    canEditRemarks={currentSchema?.owner_id === currentUser?.id}
                    onRemarkChange={handleRemarkChange}
                    pinnedTables={document.settings.pinnedTables}
                    onTogglePin={togglePinTable}
                    onAddField={handleAddField}
                    onUpdateField={handleUpdateField}
                    onDeleteField={handleDeleteField}
                    onDeleteTable={handleDeleteTable}
                    isAddingFieldProp={isAddingField}
                    onSetIsAddingField={setIsAddingField}
                    onDeleteRelation={handleDeleteRelation}
                    onReconnectRelation={handleReconnectRelation}
                    onActiveFormChange={setIsCardFormActive}
                  />
                )}
                <SchemaSearch
                  isOpen={showSearch}
                  onClose={() => setShowSearch(false)}
                  schema={schema}
                  remarks={remarks}
                  onNavigate={navigate}
                />
                <TableEditorModal
                  isOpen={showAddTableModal}
                  onClose={() => setShowAddTableModal(false)}
                  onSave={handleAddTable}
                  existingTableNames={schema.tables.map((t) => t.name)}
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
    <SettingsDialog
      dialogRef={settingsDialog}
      settings={document.settings}
      onChange={changeSettings}
      currentUser={currentUser}
      onResetPreferences={handleResetAllPreferences}
    />
    <CreatePRDialog
      dialogRef={prDialog}
      currentSchema={currentSchema}
      currentDbml={document.source}
      currentRemarks={remarks}
      currentUser={currentUser}
      onSuccess={(result) => {
        const isSync = result?.isSyncUpstream || result?.status === "approved";
        setStatus(isSync ? "Upstream changes synced successfully!" : "Pull request submitted successfully!");
        setDashboardTab("prs");
        try {
          localStorage.setItem("schema:dashboardTab", "prs");
          localStorage.setItem("schema:prFilter", isSync ? "approved" : "open");
        } catch {}
        fetchSchemas();
        if (isSync && currentSchema?.id) {
          loadSchemaById(currentSchema.id, { skipConfirm: true });
        }
      }}
    />
    <VersionHistoryDialog
      dialogRef={versionHistoryDialog}
      schemaId={currentSchema?.id || null}
      schemaName={currentSchema?.name || document.name}
      currentSource={document.source}
      currentPositions={document.positions}
      currentPinned={document.settings.pinnedTables}
      isOpen={showVersionHistory}
      versionTrigger={versionTrigger}
      onRestoreVersion={handleRestoreVersion}
      onClose={() => {
        setShowVersionHistory(false);
      }}
      onVersionCreated={(v) => {
        if (v) {
          setLatestVersion({ number: v.version_number, name: v.name });
        }
        setVersionTrigger((c) => c + 1);
        setStatus(v?.name ? `Saved milestone "${v.name}" (v${v.version_number}).` : "Version checkpoint saved.");
      }}
    />
    <dialog ref={helpDialog} className="settings-dialog" aria-labelledby="help-title"><div className="dialog-content"><div className="dialog-heading"><span className="dialog-icon"><FolderOpen size={21} /></span><form method="dialog"><button className="icon-button" aria-label="Close help"><X size={20} /></button></form></div><h2 id="help-title">Find your way around.</h2><p className="dialog-description">Your DBML, with room to explore.</p><div className="help-steps"><p><Upload size={17} /><span><strong>Bring your schema</strong>Import or drop a .dbml file, up to 2 MB. Use the editor to make changes, then press Apply.</span></p><p><Table2 size={17} /><span><strong>Get the whole picture</strong>Drag table headers to arrange them. Scroll to zoom, or use the canvas controls. Focus a table and use arrow keys to move it.</span></p><p><Play size={17} /><span><strong>Follow the connections</strong>Hover a line to reveal play controls. Choose either table to jump there. Set visibility and destination zoom independently in Settings.</span></p><p><Check size={17} /><span><strong>Keep your work</strong>Source, layout, and settings stay in this browser. Parsing runs on this Next.js server without saving your file. Export downloads your current source, including unapplied edits.</span></p></div><div className="dialog-footer"><button className="button secondary" onClick={loadExample}><FileCode2 size={15} />Load example</button><form method="dialog"><button className="button primary">Got it</button></form></div></div></dialog>
    {draggingFile && <div className="drop-overlay"><div><Upload size={36} /><h2>Drop your DBML here.</h2><p>A fresh perspective on your database.</p></div></div>}
    <AuthModal
      isOpen={showAuthModal}
      onClose={() => setShowAuthModal(false)}
      onSuccess={handleAuthSuccess}
      initialPrompt={authModalPrompt}
      forceAuth={!currentUser}
    />
    <AccountSettingsModal
      isOpen={showAccountSettingsModal}
      onClose={() => setShowAccountSettingsModal(false)}
      currentUser={currentUser}
      initialTab={accountSettingsTab}
      onUserUpdated={(updatedUser) => {
        setCurrentUser(updatedUser);
        fetchSchemas();
        setStatus(`Profile updated: ${updatedUser.name} (@${updatedUser.username})`);
        try {
          const channel = new BroadcastChannel("schema_user_channel");
          channel.postMessage({ type: "USER_CHANGED", user: updatedUser });
          channel.close();
        } catch {}
      }}
    />
    <ChangePasswordModal
      isOpen={showChangePasswordModal}
      onClose={() => setShowChangePasswordModal(false)}
    />
    <AdminUsersModal
      isOpen={showAdminUsersModal}
      onClose={() => setShowAdminUsersModal(false)}
      currentUserId={currentUser?.id}
      currentUser={currentUser}
    />
    <ReviewPRDialog
      dialogRef={workspaceReviewPrRef}
      prId={activeReviewPrId}
      currentUser={currentUser}
      onClose={() => setActiveReviewPrId(null)}
      onMerged={(outcome) => {
        if (outcome === "rejected") {
          setDashboardTab("prs");
          try {
            localStorage.setItem("schema:dashboardTab", "prs");
            localStorage.setItem("schema:prFilter", "rejected");
          } catch {}
        } else if (outcome === "approved") {
          setDashboardTab("prs");
          try {
            localStorage.setItem("schema:dashboardTab", "prs");
            localStorage.setItem("schema:prFilter", "approved");
          } catch {}
        }
        fetchSchemas();
        try {
          const channel = new BroadcastChannel("schema_user_channel");
          channel.postMessage({ type: "PR_UPDATED", prId: activeReviewPrId, status: outcome });
          channel.close();
        } catch {}
      }}
    />
    <ConfirmDialog
      isOpen={confirmDialogConfig.isOpen}
      title={confirmDialogConfig.title}
      message={confirmDialogConfig.message}
      confirmLabel={confirmDialogConfig.confirmLabel}
      cancelLabel={confirmDialogConfig.cancelLabel}
      variant={confirmDialogConfig.variant}
      loading={confirmDialogConfig.loading}
      onConfirm={confirmDialogConfig.onConfirm}
      onCancel={
        confirmDialogConfig.onCancel ||
        (() => setConfirmDialogConfig((prev) => ({ ...prev, isOpen: false })))
      }
    />
  </div>;
}

function KeyRoundIcon() { return <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="5" cy="5" r="3" /><path d="m7.5 7.5 6 6m-2-2 2-2m-4 0 2-2" /></svg>; }
