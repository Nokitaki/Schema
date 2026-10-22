"use client";

import { useCallback, useRef, useState, useEffect } from "react";
import { ArrowDownLeft, ArrowUpRight, Check, ChevronRight, GripHorizontal, KeyRound, Link2, MessageSquareText, Palette, RotateCcw, Globe, Table2, X, Pin, PinOff, Plus, Pencil, Trash2, AlertTriangle, Maximize2, Minimize2, Sparkles, Shuffle, Copy } from "lucide-react";
import { cardinalityLabel, displayTableName, resolveCardinalityType, getFieldForeignKeys, type DiagramSchema, type SchemaRelation, type SchemaField } from "@/lib/schema";
import { PRESET_HEADER_COLORS, getRandomHeaderColor } from "@/lib/colors";
import { FieldEditorForm } from "./field-editor-form";
import type { FieldInput, FieldRelationshipInput } from "@/lib/dbml-fields";

function getFieldInitialRelationship(
  schema: DiagramSchema,
  tableId: string,
  fieldName: string
): FieldRelationshipInput | null {
  const fks = getFieldForeignKeys(schema, tableId, fieldName);
  if (fks.length === 0) return null;
  const rel = schema.relations.find((r) =>
    (r.source.tableId === tableId && r.source.fieldNames.includes(fieldName)) ||
    (r.target.tableId === tableId && r.target.fieldNames.includes(fieldName))
  );
  let type: ">" | "<" | "-" | "<>" = ">";
  if (rel) {
    if (rel.source.cardinality === "*" && rel.target.cardinality === "*") {
      type = "<>";
    } else if (rel.source.cardinality === "1" && rel.target.cardinality === "1") {
      type = "-";
    } else if (rel.source.tableId === tableId && rel.source.cardinality === "1" && rel.target.cardinality === "*") {
      type = "<";
    } else {
      type = ">";
    }
  }
  const targetTbl = schema.tables.find(
    (t) => t.name.toLowerCase() === fks[0].targetTableName.toLowerCase()
  );
  const targetFld = targetTbl?.fields.find(
    (f) => f.name.toLowerCase() === fks[0].targetFieldName.toLowerCase()
  );
  const targetOptional = targetFld ? !targetFld.primaryKey && !targetFld.notNull : false;

  return {
    type,
    targetTable: fks[0].targetTableName,
    targetField: fks[0].targetFieldName,
    targetOptional,
  };
}

const DEFAULT_CARD_WIDTH = 320;
const MIN_CARD_WIDTH = 280;
const MAX_CARD_WIDTH = 1400;

interface ActiveViewContext {
  isTableDetails?: boolean;
  isFieldEditor?: boolean;
  isRelationDetails?: boolean;
  isFieldDetails?: boolean;
  tableName?: string;
}

function measureTextUnconstrained(text: string, referenceEl?: HTMLElement | null): number {
  if (!text) return 0;

  // 1. Precise Canvas 2D measurement (sub-pixel accurate, unconstrained by parent overflow/flexbox)
  if (typeof document !== "undefined") {
    try {
      const canvas =
        (measureTextUnconstrained as any)._canvas ||
        ((measureTextUnconstrained as any)._canvas = document.createElement("canvas"));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        let font = "600 15px var(--font-mono), monospace";
        if (referenceEl) {
          const style = window.getComputedStyle(referenceEl);
          const weight = style.fontWeight || "600";
          const size = style.fontSize || "15px";
          const family = style.fontFamily || "monospace";
          font = `${weight} ${size} ${family}`;
        }
        ctx.font = font;
        const metrics = ctx.measureText(text);
        if (metrics && metrics.width > 0) {
          return Math.ceil(metrics.width);
        }
      }
    } catch {}
  }

  // 2. Offscreen / unconstrained measurement fallback via DOM scrollWidth if unclipped
  if (referenceEl && typeof document !== "undefined") {
    try {
      if (referenceEl.scrollWidth && referenceEl.scrollWidth > referenceEl.clientWidth) {
        return Math.ceil(referenceEl.scrollWidth);
      }
      const range = document.createRange();
      range.selectNodeContents(referenceEl);
      const rect = range.getBoundingClientRect();
      if (rect.width > 0) {
        return Math.ceil(rect.width);
      }
    } catch {}
  }

  // 3. Fallback: 15px monospace character width multiplier (approx 9.6px per char)
  return Math.ceil(text.length * 9.6);
}

function getIntrinsicTextWidth(el: HTMLElement | null): number {
  if (!el) return 0;
  return measureTextUnconstrained(el.textContent || "", el);
}

function measureOptimalCardWidth(card: HTMLElement, activeView?: ActiveViewContext): number {
  const windowMax = typeof window !== "undefined" ? Math.max(MIN_CARD_WIDTH, window.innerWidth - 32) : 900;
  const maxWidth = Math.min(windowMax, 900);

  // -------------------------------------------------------------
  // HIERARCHY RANK 1 (TOP): Table Details View
  // Check [table name on Table Details] FIRST, then table fields list
  // Note: "Table note" is explicitly EXCLUDED from the hierarchy basis for dynamic expansion.
  // Notes wrap naturally and do not inflate the card width.
  // -------------------------------------------------------------
  const isTableDetails = activeView?.isTableDetails ?? Boolean(
    card.querySelector(".details-card-eyebrow")?.textContent?.includes("TABLE DETAILS")
  );

  if (isTableDetails) {
    // -------------------------------------------------------------
    // 1A. HIERARCHY RANK 1 (TOP): Table Name on Table Details
    // Must guarantee that the full unclipped table name NEVER results in an ellipsis.
    // Accounts for:
    // - Unconstrained table name text width
    // - Table header color indicator dot
    // - The newly added copy button (.details-copy-btn) + gap
    // - Right-aligned title actions (pin, color palette, add field)
    // - Card body padding (16px left + 16px right = 32px)
    // - Card borders (2px)
    // - Gaps between all items (28px)
    // - Safety breathing buffer (24px) to prevent any ellipsis threshold
    // -------------------------------------------------------------
    const titleRow = card.querySelector(".details-title-row") as HTMLElement | null;
    let tableNameWidth = 0;

    const rawTableName = activeView?.tableName || titleRow?.querySelector("h2")?.textContent || "";
    if (rawTableName || titleRow) {
      const titleH2 = titleRow?.querySelector("h2") as HTMLElement | null;
      const indicator = titleRow?.querySelector(".details-color-indicator") as HTMLElement | null;
      const copyBtn = titleRow?.querySelector(".details-copy-btn") as HTMLElement | null;
      const actions = titleRow?.querySelector("div[style*='margin-left: auto'], .details-title-actions") as HTMLElement | null;

      const textWidth = measureTextUnconstrained(rawTableName, titleH2);
      const indicatorWidth = indicator ? Math.max(indicator.offsetWidth, 10) : 10;
      // Copy button: 24px button width (was previously missing, causing table name to truncate)
      const copyBtnWidth = copyBtn ? Math.max(copyBtn.offsetWidth, 24) : 24;
      // Actions container: pin (24) + palette (26) + gaps (4) = ~54-60px
      const actionsWidth = actions ? Math.max(actions.offsetWidth, 60) : 60;

      // Card body padding: 32px (16px left + 16px right)
      // Card border: 2px
      // Gaps:
      // indicator -> h2: 8px
      // h2 -> copyBtn: 8px
      // copyBtn -> actions (margin-left: auto): minimum 14px
      // Safety breathing margin so text never touches or hits ellipsis threshold: 24px
      const fixedHorizontalSpans = 32 + 2 + 8 + 8 + 14 + 24; // 88px
      tableNameWidth = textWidth + indicatorWidth + copyBtnWidth + actionsWidth + fixedHorizontalSpans;
    }

    // -------------------------------------------------------------
    // 1B. SECOND HIERARCHY: Check Table Fields List (Intrinsic unconstrained row measurements)
    // -------------------------------------------------------------
    const fieldRows = card.querySelectorAll(".table-field-row");
    let maxFieldRowWidth = 0;
    fieldRows.forEach((row) => {
      const codeEl = row.querySelector(".table-field-main code") as HTMLElement | null;
      const pillEl = row.querySelector(".field-type-pill") as HTMLElement | null;
      const reqEl = row.querySelector(".field-req-dot") as HTMLElement | null;
      const actions = row.querySelector(".table-field-actions") as HTMLElement | null;

      const nameWidth = measureTextUnconstrained(codeEl?.textContent || "", codeEl);
      const pillWidth = pillEl ? measureTextUnconstrained(pillEl.textContent || "", pillEl) + 12 : 0;
      const reqWidth = reqEl ? 8 : 0;
      // .table-field-actions contains: copy-btn (22px) + pencil (22px) + trash2 (22px) + gaps
      const actionsWidth = actions ? Math.max(actions.offsetWidth, 72) : 72;

      // icon (16) + name + req + pill + actions + inner gaps (24) + row padding (16) + card padding (34) + buffer (18) = 110px
      const rowContentW = nameWidth + reqWidth + pillWidth + actionsWidth + 110;
      if (rowContentW > maxFieldRowWidth) maxFieldRowWidth = rowContentW;
    });

    // NOTE: "Table note" is strictly EXCLUDED as a basis for dynamic expansion in the hierarchy.
    // Table notes wrap naturally into multi-line paragraphs and must never inflate the card width.
    const optimalTableWidth = Math.max(
      tableNameWidth,
      maxFieldRowWidth,
      340
    );
    return Math.max(MIN_CARD_WIDTH, Math.min(maxWidth, Math.round(optimalTableWidth)));
  }

  // -------------------------------------------------------------
  // HIERARCHY RANK 2: Field Editor Form (Adding new field / Editing field)
  // Base width on dynamic filling fields like reference-connection-badge
  // -------------------------------------------------------------
  const isFieldEditor = activeView?.isFieldEditor ?? Boolean(card.querySelector(".field-editor-form"));
  if (isFieldEditor) {
    const refBadge = card.querySelector(".reference-connection-badge") as HTMLElement | null;
    if (refBadge) {
      const leftCode = refBadge.querySelector(".badge-field-item.left code") as HTMLElement | null;
      const leftBtn = refBadge.querySelector(".badge-field-item.left .ref-toggle-btn") as HTMLElement | null;
      const rightCode = refBadge.querySelector(".badge-field-item.right code") as HTMLElement | null;
      const rightBtn = refBadge.querySelector(".badge-field-item.right .ref-toggle-btn") as HTMLElement | null;
      const arrow = refBadge.querySelector(".ref-arrow-center") as HTMLElement | null;

      const leftNeeded = Math.max(
        getIntrinsicTextWidth(leftCode),
        leftBtn ? leftBtn.offsetWidth : 0,
        105
      );
      const rightNeeded = Math.max(
        getIntrinsicTextWidth(rightCode),
        rightBtn ? rightBtn.offsetWidth : 0,
        105
      );
      const arrowNeeded = arrow ? arrow.offsetWidth : 28;

      // Inner gaps (20) + badge padding (24) + config box padding (20) + card padding (32) + buffer (18) = 114px
      const neededWidth = leftNeeded + rightNeeded + arrowNeeded + 114;
      return Math.max(380, Math.min(maxWidth, Math.round(neededWidth)));
    }

    // Clean compact field editor form without active foreign key link
    return 380;
  }

  // -------------------------------------------------------------
  // HIERARCHY RANK 3: Relationship Details View
  // Base width on the badges and arrow, ensuring zero horizontal scrollbar
  // -------------------------------------------------------------
  const isRelationDetails = activeView?.isRelationDetails ?? Boolean(
    card.querySelector(".details-card-eyebrow")?.textContent?.includes("RELATIONSHIP")
  );
  const tagsContainer = card.querySelector(".relation-header-tags") as HTMLElement | null;
  if (isRelationDetails || tagsContainer) {
    if (tagsContainer) {
      const badges = tagsContainer.querySelectorAll(".relation-endpoint-badge");
      if (badges.length > 0) {
        let totalBadgesSpan = 0;
        badges.forEach((b) => {
          const badgeEl = b as HTMLElement;
          const codeEl = badgeEl.querySelector(".relation-table-code") as HTMLElement | null;
          const fieldEl = badgeEl.querySelector(".relation-field-name") as HTMLElement | null;
          const intrinsicTextWidth = Math.max(
            getIntrinsicTextWidth(codeEl),
            getIntrinsicTextWidth(fieldEl)
          );
          // Each badge padding (20px) + border (2px) + cushion (2px) = 24px
          const badgeSpan = Math.max(badgeEl.offsetWidth, intrinsicTextWidth + 24);
          totalBadgesSpan += badgeSpan;
        });
        const arrow = tagsContainer.querySelector(".relation-flow-arrow") as HTMLElement | null;
        const arrowWidth = arrow ? Math.max(arrow.offsetWidth, 14) : 14;
        // Total badges span + arrow + gaps (16px) + card body padding (32px) + card border (2px) + buffer (4px) = 54px
        const calculatedWidth = totalBadgesSpan + arrowWidth + 54;
        // Also compare against natural tagsContainer scrollWidth (scrollWidth + 38px padding/border)
        const naturalWidth = tagsContainer.scrollWidth > 0 ? tagsContainer.scrollWidth + 38 : calculatedWidth;
        const targetWidth = Math.max(calculatedWidth, naturalWidth);
        return Math.max(MIN_CARD_WIDTH, Math.min(maxWidth, Math.round(targetWidth)));
      }
    }
  }

  // -------------------------------------------------------------
  // HIERARCHY RANK 4: Field Details View
  // -------------------------------------------------------------
  const isFieldDetails = activeView?.isFieldDetails ?? Boolean(
    card.querySelector(".details-card-eyebrow")?.textContent?.includes("FIELD DETAILS")
  );
  if (isFieldDetails) {
    const titleRow = card.querySelector(".details-title-row") as HTMLElement | null;
    let fieldTitleWidth = 0;
    const rawFieldName = activeView?.tableName || titleRow?.querySelector("h2")?.textContent || "";
    if (titleRow || rawFieldName) {
      const h2 = titleRow?.querySelector("h2") as HTMLElement | null;
      const indicator = titleRow?.querySelector(".details-color-indicator") as HTMLElement | null;
      const copyBtn = titleRow?.querySelector(".details-copy-btn") as HTMLElement | null;
      const actions = titleRow?.querySelector("div[style*='margin-left: auto']") as HTMLElement | null;

      const textWidth = measureTextUnconstrained(rawFieldName, h2);
      const indicatorWidth = indicator ? Math.max(indicator.offsetWidth, 10) : 10;
      const copyBtnWidth = copyBtn ? Math.max(copyBtn.offsetWidth, 24) : 24;
      const actionsWidth = actions ? Math.max(actions.offsetWidth, 56) : 56;
      const fixedHorizontalSpans = 32 + 2 + 8 + 8 + 14 + 24; // 88px
      fieldTitleWidth = textWidth + indicatorWidth + copyBtnWidth + actionsWidth + fixedHorizontalSpans;
    }
    return Math.max(MIN_CARD_WIDTH, Math.min(maxWidth, Math.round(Math.max(fieldTitleWidth, 340))));
  }

  // -------------------------------------------------------------
  // HIERARCHY RANK 5: Default Fallback
  // -------------------------------------------------------------
  return 340;
}

interface DetailsCardProps {
  schema: DiagramSchema;
  selectedTable: string | null;
  selectedField: string | null;
  selectedRelation: string | null;
  position: { x: number; y: number } | null;
  onPositionChange: (pos: { x: number; y: number } | null) => void;
  onNavigate: (id: string, fieldName?: string) => void;
  onInspect: (id: string, field?: string) => void;
  onClear: () => void;
  onTableColorChange?: (tableId: string, color: string) => void;
  isPersonalColor?: boolean;
  onResetTableColor?: (tableId: string) => void;
  onCommitTableColorToDbml?: (tableId: string, color: string) => void;
  onRandomizeAllColors?: () => void;
  remarks?: Record<string, string>;
  canEditRemarks?: boolean;
  onRemarkChange?: (targetType: "table" | "field", targetName: string, text: string) => void;
  pinnedTables?: Record<string, boolean>;
  onTogglePin?: (tableId: string) => void;
  onDeleteTable?: (tableId: string) => void;
  onAddField?: (tableId: string, field: FieldInput) => void;
  onUpdateField?: (tableId: string, oldFieldName: string, updatedField: FieldInput) => void;
  onDeleteField?: (tableId: string, fieldName: string) => void;
  isAddingFieldProp?: boolean;
  onSetIsAddingField?: (isAdding: boolean) => void;
  onDeleteRelation?: (relation: SchemaRelation) => void;
  onReconnectRelation?: (
    relation: SchemaRelation,
    newParams: {
      sourceTable: string;
      sourceField: string;
      targetTable: string;
      targetField: string;
      type: ">" | "<" | "-" | "<>";
    }
  ) => void;
  onActiveFormChange?: (isActive: boolean) => void;
}

export function DetailsCard(props: DetailsCardProps) {
  const {
    schema,
    selectedTable,
    selectedField,
    selectedRelation,
    position,
    onPositionChange,
    onNavigate,
    onInspect,
    onClear,
    onTableColorChange,
    isPersonalColor = false,
    onResetTableColor,
    onCommitTableColorToDbml,
    onRandomizeAllColors,
    remarks = {},
    canEditRemarks = false,
    onRemarkChange,
    pinnedTables,
    onTogglePin,
    onDeleteTable,
    onAddField,
    onUpdateField,
    onDeleteField,
    isAddingFieldProp,
    onSetIsAddingField,
    onDeleteRelation,
    onReconnectRelation,
    onActiveFormChange,
  } = props;
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [editingRemark, setEditingRemark] = useState(false);
  const [remarkInput, setRemarkInput] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  
  // Persistent user preference for expand mode and dynamic widths
  const [isExpanded, setIsExpanded] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem("schema:detailsCardIsExpanded") === "true";
    } catch {
      return false;
    }
  });

  const [isManualExpandedWidth, setIsManualExpandedWidth] = useState(false);
  const [userCustomExpandedWidth, setUserCustomExpandedWidth] = useState<number | null>(null);
  const [dynamicExpandedWidth, setDynamicExpandedWidth] = useState<number>(380);

  const [standardWidth, setStandardWidth] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_CARD_WIDTH;
    try {
      const saved =
        localStorage.getItem("schema:detailsCardStandardWidth") ||
        localStorage.getItem("schema:detailsCardWidth");
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= MIN_CARD_WIDTH && val <= MAX_CARD_WIDTH) {
          return val;
        }
      }
    } catch {}
    return DEFAULT_CARD_WIDTH;
  });

  const cardWidth = isExpanded
    ? (isManualExpandedWidth && userCustomExpandedWidth !== null ? userCustomExpandedWidth : dynamicExpandedWidth)
    : standardWidth;

  const isExpandedRef = useRef(isExpanded);
  useEffect(() => {
    isExpandedRef.current = isExpanded;
  }, [isExpanded]);

  const updateCardWidth = useCallback((newWidth: number) => {
    const clamped = Math.max(MIN_CARD_WIDTH, Math.min(MAX_CARD_WIDTH, newWidth));
    if (isExpandedRef.current) {
      setIsManualExpandedWidth(true);
      setUserCustomExpandedWidth(clamped);
      try {
        localStorage.setItem("schema:detailsCardExpandedWidth", clamped.toString());
      } catch {}
    } else {
      setStandardWidth(clamped);
      try {
        localStorage.setItem("schema:detailsCardStandardWidth", clamped.toString());
        localStorage.setItem("schema:detailsCardWidth", clamped.toString());
      } catch {}
    }
  }, []);

  const [localIsAddingField, setLocalIsAddingField] = useState(false);
  const [editingFieldItem, setEditingFieldItem] = useState<SchemaField | null>(null);
  const [deletingFieldItem, setDeletingFieldItem] = useState<SchemaField | null>(null);
  const [deletingTable, setDeletingTable] = useState(false);
  const [isDeletingRelation, setIsDeletingRelation] = useState(false);
  const [isEditingRelation, setIsEditingRelation] = useState(false);
  const [reconnectType, setReconnectType] = useState<">" | "<" | "-" | "<>">(">");
  const [reconnectTargetTable, setReconnectTargetTable] = useState<string>("");
  const [reconnectTargetField, setReconnectTargetField] = useState<string>("");
  const cardRef = useRef<HTMLElement | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = useCallback((text: string, key: string) => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
      } else if (typeof document !== "undefined") {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1600);
    } catch (e) {
      console.error("Failed to copy text:", e);
    }
  }, []);

  const isAddingField = isAddingFieldProp !== undefined ? isAddingFieldProp : localIsAddingField;
  const setIsAddingField = (val: boolean) => {
    setLocalIsAddingField(val);
    onSetIsAddingField?.(val);
  };

  useEffect(() => {
    // Reset temporary states and manual drag overrides on table/field/relation selection change
    setEditingFieldItem(null);
    setDeletingFieldItem(null);
    setDeletingTable(false);
    setIsDeletingRelation(false);
    setIsEditingRelation(false);
    setIsManualExpandedWidth(false);
    setUserCustomExpandedWidth(null);
  }, [selectedTable, selectedField, selectedRelation]);

  const isSubformActive = Boolean(
    isAddingField ||
    editingFieldItem ||
    deletingFieldItem ||
    deletingTable ||
    isEditingRelation ||
    isDeletingRelation
  );

  useEffect(() => {
    onActiveFormChange?.(isSubformActive);
  }, [isSubformActive, onActiveFormChange]);

  const handleCloseCard = () => {
    if (isAddingField) {
      setIsAddingField(false);
      return;
    }
    if (editingFieldItem) {
      setEditingFieldItem(null);
      return;
    }
    if (deletingFieldItem) {
      setDeletingFieldItem(null);
      return;
    }
    if (deletingTable) {
      setDeletingTable(false);
      return;
    }
    if (isEditingRelation) {
      setIsEditingRelation(false);
      return;
    }
    if (isDeletingRelation) {
      setIsDeletingRelation(false);
      return;
    }
    onClear();
  };

  const table = schema.tables.find((item) => item.id === selectedTable);
  const field = table?.fields.find((item) => item.name === selectedField);
  const relation = schema.relations.find((item) => item.id === selectedRelation);
  const relationTargetTable = relation
    ? schema.tables.find(
        (t) => t.id === relation.target.tableId || t.name.toLowerCase() === relation.target.tableId.toLowerCase()
      )
    : undefined;
  const relationTargetField = relation && relationTargetTable
    ? relationTargetTable.fields.find(
        (f) => relation.target.fieldNames.includes(f.name)
      )
    : undefined;
  const isTableDetails = Boolean(table && !field && !relation && !isAddingField && !editingFieldItem);
  const isFieldEditor = Boolean(isAddingField || editingFieldItem);
  const isRelationDetails = Boolean(relation && !table);
  const isFieldDetails = Boolean(table && field);

  const resetPosition = useCallback(() => {
    setIsResetting(true);
    onPositionChange(null);
    setIsExpanded(false);
    setIsManualExpandedWidth(false);
    setUserCustomExpandedWidth(null);
    setStandardWidth(DEFAULT_CARD_WIDTH);
    try {
      localStorage.setItem("schema:detailsCardIsExpanded", "false");
      localStorage.removeItem("schema:detailsCardExpandedWidth");
      localStorage.setItem("schema:detailsCardStandardWidth", DEFAULT_CARD_WIDTH.toString());
      localStorage.setItem("schema:detailsCardWidth", DEFAULT_CARD_WIDTH.toString());
    } catch {}
    setTimeout(() => setIsResetting(false), 240);
  }, [onPositionChange]);

  const toggleExpand = useCallback(() => {
    setIsExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("schema:detailsCardIsExpanded", next ? "true" : "false");
      } catch {}
      if (next) {
        setIsManualExpandedWidth(false);
        setUserCustomExpandedWidth(null);
        if (cardRef.current) {
          requestAnimationFrame(() => {
            if (cardRef.current) {
              const optimal = measureOptimalCardWidth(cardRef.current, {
                isTableDetails,
                isFieldEditor,
                isRelationDetails,
                isFieldDetails,
                tableName: field ? field.name : (table ? displayTableName(table) : undefined),
              });
              setDynamicExpandedWidth(optimal);
            }
          });
        }
      }
      return next;
    });
  }, [isTableDetails, isFieldEditor, isRelationDetails, isFieldDetails, table, field]);

  // Dynamically compute optimal card width based on active content when expanded
  useEffect(() => {
    if (!isExpanded || isManualExpandedWidth) return;
    const card = cardRef.current;
    if (!card) return;

    const updateOptimalWidth = () => {
      if (!cardRef.current) return;
      const optimal = measureOptimalCardWidth(cardRef.current, {
        isTableDetails,
        isFieldEditor,
        isRelationDetails,
        isFieldDetails,
        tableName: field ? field.name : (table ? displayTableName(table) : undefined),
      });
      setDynamicExpandedWidth((prev) => {
        if (Math.abs(prev - optimal) > 3) {
          return optimal;
        }
        return prev;
      });
    };

    const animId = requestAnimationFrame(updateOptimalWidth);

    const observer = new MutationObserver(() => {
      requestAnimationFrame(updateOptimalWidth);
    });

    observer.observe(card, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
    };
  }, [
    isExpanded,
    isManualExpandedWidth,
    isTableDetails,
    isFieldEditor,
    isRelationDetails,
    isFieldDetails,
    selectedTable,
    selectedField,
    selectedRelation,
    isAddingField,
    editingFieldItem,
  ]);

  const startResizeLeft = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (window.innerWidth <= 700) return;
    event.preventDefault();
    event.stopPropagation();

    const card = cardRef.current;
    if (!card) return;
    const container = card.parentElement;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const startWidth = card.offsetWidth;
    const startPointerX = event.clientX;
    const isDockedDefault = !position;
    const currentCardLeft = cardRect.left - containerRect.left;
    const cardRight = currentCardLeft + startWidth;

    setIsResizing(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startPointerX;
      const maxAllowedWidth = Math.max(MIN_CARD_WIDTH, containerRect.width - 28);

      if (isDockedDefault) {
        // Docked on right: dragging left (negative deltaX) increases width
        const nextWidth = Math.max(MIN_CARD_WIDTH, Math.min(maxAllowedWidth, startWidth - deltaX));
        updateCardWidth(Math.round(nextWidth));
      } else {
        // Floating at custom (x, y): left edge moves, right edge stays anchored
        let nextLeft = currentCardLeft + deltaX;
        let nextWidth = cardRight - nextLeft;

        if (nextWidth < MIN_CARD_WIDTH) {
          nextWidth = MIN_CARD_WIDTH;
          nextLeft = cardRight - MIN_CARD_WIDTH;
        } else if (nextWidth > maxAllowedWidth) {
          nextWidth = maxAllowedWidth;
          nextLeft = cardRight - maxAllowedWidth;
        }

        nextLeft = Math.max(8, nextLeft);
        nextWidth = Math.min(nextWidth, cardRight - nextLeft);

        updateCardWidth(Math.round(nextWidth));
        onPositionChange({ x: Math.round(nextLeft), y: position.y });
      }
    };

    const onPointerUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }, [position, onPositionChange, updateCardWidth]);

  const startResizeRight = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (window.innerWidth <= 700) return;
    event.preventDefault();
    event.stopPropagation();

    const card = cardRef.current;
    if (!card) return;
    const container = card.parentElement;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const startWidth = card.offsetWidth;
    const startPointerX = event.clientX;
    const isDockedDefault = !position;
    const currentCardLeft = cardRect.left - containerRect.left;

    setIsResizing(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startPointerX;

      if (isDockedDefault) {
        const maxAllowedWidth = Math.max(MIN_CARD_WIDTH, containerRect.width - 28);
        const nextWidth = Math.max(MIN_CARD_WIDTH, Math.min(maxAllowedWidth, startWidth - deltaX));
        updateCardWidth(Math.round(nextWidth));
      } else {
        const maxAllowedWidth = Math.max(MIN_CARD_WIDTH, containerRect.width - currentCardLeft - 8);
        const nextWidth = Math.max(MIN_CARD_WIDTH, Math.min(maxAllowedWidth, startWidth + deltaX));
        updateCardWidth(Math.round(nextWidth));
      }
    };

    const onPointerUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }, [position, onPositionChange, updateCardWidth]);

  const startDrag = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (window.innerWidth <= 700) return;
    const target = event.target as HTMLElement;
    if (target.closest("button") || target.closest(".details-card-resize-handle")) return;

    const card = cardRef.current;
    if (!card) return;
    const container = card.parentElement;
    if (!container) return;

    event.preventDefault();

    const containerRect = container.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();

    const currentX = cardRect.left - containerRect.left;
    const currentY = cardRect.top - containerRect.top;
    const startPointerX = event.clientX;
    const startPointerY = event.clientY;

    setIsDragging(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startPointerX;
      const dy = moveEvent.clientY - startPointerY;

      const currentCardWidth = card.offsetWidth;
      const maxX = Math.max(0, containerRect.width - currentCardWidth - 8);
      const maxY = Math.max(0, containerRect.height - 48);

      const nextX = Math.max(8, Math.min(maxX, currentX + dx));
      const nextY = Math.max(8, Math.min(maxY, currentY + dy));

      onPositionChange({ x: Math.round(nextX), y: Math.round(nextY) });
    };

    const onPointerUp = () => {
      setIsDragging(false);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }, [onPositionChange]);

  const foreignKeys = (table && field) ? getFieldForeignKeys(schema, table.id, field.name) : [];

  if (!table && !relation) return null;

  const targetKey = field ? `${table?.name}.${field.name}` : table?.name;
  const currentRemark = targetKey ? remarks[targetKey] || "" : "";

  return (
    <aside
      ref={cardRef}
      className={`floating-details-card nodrag nopan ${isDragging ? "is-dragging" : ""} ${isResizing ? "is-resizing" : ""} ${isResetting ? "is-resetting" : ""} ${isExpanded ? "is-expanded is-expanded-mode" : ""}`}
      style={{
        width: `${cardWidth}px`,
        ...(position
          ? {
              top: `${position.y}px`,
              left: `${position.x}px`,
              right: "auto",
              bottom: "auto",
            }
          : {}),
      }}
      aria-label="Selection details"
    >
      <div
        className="details-card-resize-handle left"
        onPointerDown={startResizeLeft}
        onDoubleClick={toggleExpand}
        title={`Drag to resize width (Double-click to ${isExpanded ? "collapse" : "expand"})`}
        aria-hidden="true"
      />
      <div
        className="details-card-resize-handle right"
        onPointerDown={startResizeRight}
        onDoubleClick={toggleExpand}
        title={`Drag to resize width (Double-click to ${isExpanded ? "collapse" : "expand"})`}
        aria-hidden="true"
      />
      <div className="details-card-header" onPointerDown={startDrag}>
        <div className="details-header-title-group">
          <GripHorizontal size={13} className="details-drag-grip" aria-hidden="true" />
          <span className="details-card-eyebrow">
            {field ? "FIELD DETAILS" : relation ? "RELATIONSHIP" : "TABLE DETAILS"}
          </span>
        </div>
        <div className="details-header-actions">
          {relation && !isEditingRelation && !isDeletingRelation && (
            <>
              {onReconnectRelation && (
                <button
                  type="button"
                  className="icon-button details-action-btn reconnect-btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    const initialTargetTable = relationTargetTable?.name || schema.tables[0]?.name || "";
                    setReconnectTargetTable(initialTargetTable);
                    const t = schema.tables.find(
                      (tbl) => tbl.name.toLowerCase() === initialTargetTable.toLowerCase()
                    );
                    setReconnectTargetField(
                      relationTargetField?.name ||
                      relation.target.fieldNames[0] ||
                      (t?.fields[0]?.name ?? "")
                    );
                    let currentType: ">" | "<" | "-" | "<>" = ">";
                    if (relation.source.cardinality === "*" && relation.target.cardinality === "*") {
                      currentType = "<>";
                    } else if (relation.source.cardinality === "1" && relation.target.cardinality === "1") {
                      currentType = "-";
                    } else if (relation.source.cardinality === "1" && relation.target.cardinality === "*") {
                      currentType = "<";
                    }
                    setReconnectType(currentType);
                    setIsEditingRelation(true);
                    setIsDeletingRelation(false);
                  }}
                  title="Reconnect relationship to another table/column or change link type"
                  aria-label="Reconnect relationship"
                >
                  <Link2 size={13} />
                </button>
              )}
              {onDeleteRelation && (
                <button
                  type="button"
                  className="icon-button details-action-btn disconnect-btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    setIsDeletingRelation(true);
                    setIsEditingRelation(false);
                  }}
                  title="Disconnect foreign key reference"
                  aria-label="Disconnect relationship"
                >
                  <Trash2 size={13} />
                </button>
              )}
              <span className="details-header-separator" />
            </>
          )}
          <button
            className={`icon-button details-expand-btn ${isExpanded ? "is-active" : ""}`}
            onClick={(event) => {
              event.stopPropagation();
              toggleExpand();
            }}
            aria-label={isExpanded ? `Collapse width (${standardWidth}px)` : `Auto-expand to content (${cardWidth}px)`}
            title={isExpanded ? `Collapse to compact width (${standardWidth}px)` : `Auto-expand to dynamic content width`}
          >
            {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <button
            className="icon-button details-reset-btn"
            onClick={(event) => {
              event.stopPropagation();
              resetPosition();
            }}
            disabled={!position && !isExpanded && standardWidth === DEFAULT_CARD_WIDTH}
            aria-label="Reset to upper right default position & width"
            title={position || isExpanded || standardWidth !== DEFAULT_CARD_WIDTH ? "Reset position & width (320px)" : "Default position & width (320px)"}
          >
            <RotateCcw size={13} />
          </button>
          <button
            className="icon-button details-close-btn"
            onClick={(event) => {
              event.stopPropagation();
              handleCloseCard();
            }}
            aria-label="Close details"
            title="Close details"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="details-card-body">
        {table && (
          <>
            <div className="details-title-row">
              <span className="details-color-indicator" style={{ background: table.color }} />
              <h2>{field ? field.name : displayTableName(table)}</h2>
              <button
                type="button"
                className="icon-button details-copy-btn"
                onClick={() => handleCopy(field ? field.name : table.name, "title_copy")}
                title={copiedKey === "title_copy" ? "Copied!" : `Copy ${field ? "field" : "table"} name (${field ? field.name : table.name})`}
                aria-label={`Copy ${field ? "field" : "table"} name`}
              >
                {copiedKey === "title_copy" ? (
                  <Check size={13} style={{ color: "var(--accent)" }} />
                ) : (
                  <Copy size={13} />
                )}
              </button>
              {field ? (
                <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "4px" }}>
                  <button
                    className="icon-button details-field-action-btn"
                    onClick={() => {
                      setEditingFieldItem(field);
                      setDeletingFieldItem(null);
                    }}
                    title="Edit field properties"
                    aria-label="Edit field properties"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    className="icon-button details-field-action-btn delete-action"
                    onClick={() => {
                      setDeletingFieldItem(field);
                      setEditingFieldItem(null);
                    }}
                    title="Delete field"
                    aria-label="Delete field"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ) : (
                <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "4px" }}>
                  {onTogglePin && (
                    <button
                      className={`icon-button details-pin-btn ${pinnedTables?.[table.id] ? "is-pinned" : ""}`}
                      onClick={() => onTogglePin(table.id)}
                      title={pinnedTables?.[table.id] ? "Position is pinned & locked (click to unpin)" : "Pin position & lock table"}
                      aria-label={pinnedTables?.[table.id] ? "Unpin table position" : "Pin table position"}
                    >
                      {pinnedTables?.[table.id] ? <PinOff size={14} /> : <Pin size={14} />}
                    </button>
                  )}
                  {onTableColorChange && (
                    <button
                      className="icon-button details-color-picker-trigger"
                      onClick={() => setShowColorPicker(!showColorPicker)}
                      title="Customize table header color"
                      aria-label="Customize table header color"
                      aria-expanded={showColorPicker}
                    >
                      <Palette size={14} />
                    </button>
                  )}
                  {onDeleteTable && (
                    <button
                      className="icon-button details-field-action-btn delete-action"
                      onClick={() => setDeletingTable(true)}
                      title={`Delete table "${table.name}"`}
                      aria-label={`Delete table ${table.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {!field && showColorPicker && onTableColorChange && (
              <div className="details-color-picker-section">
                <div className="details-color-picker-header">
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span>HEADER COLOR</span>
                    {isPersonalColor && (
                      <span
                        style={{
                          fontSize: "10px",
                          background: "var(--accent-subtle)",
                          color: "var(--accent-strong)",
                          padding: "1px 6px",
                          borderRadius: "4px",
                          fontWeight: 600,
                        }}
                      >
                        Personal
                      </span>
                    )}
                  </div>
                  <div className="color-input-wrap">
                    <input
                      type="color"
                      value={table.color}
                      onChange={(e) => onTableColorChange?.(table.id, e.target.value)}
                      title="Choose custom color"
                      aria-label="Color picker input"
                    />
                    <code>{table.color.toUpperCase()}</code>
                    {onTableColorChange && (
                      <button
                        type="button"
                        className="icon-button"
                        style={{ width: "22px", height: "22px", padding: 0 }}
                        onClick={() => onTableColorChange(table.id, getRandomHeaderColor())}
                        title="Pick a random color for this table"
                        aria-label="Pick a random color for this table"
                      >
                        <Sparkles size={12} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="preset-colors-grid">
                  {PRESET_HEADER_COLORS.map((preset) => (
                    <button
                      key={preset}
                      className={`preset-color-swatch ${table.color.toLowerCase() === preset.toLowerCase() ? "is-selected" : ""}`}
                      style={{ background: preset }}
                      onClick={() => onTableColorChange?.(table.id, preset)}
                      title={preset}
                      aria-label={`Select color ${preset}`}
                    >
                      {table.color.toLowerCase() === preset.toLowerCase() && (
                        <Check size={11} className="swatch-check" />
                      )}
                    </button>
                  ))}
                </div>
                {(onRandomizeAllColors || isPersonalColor) && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginTop: "10px",
                      paddingTop: "8px",
                      borderTop: "1px solid var(--border)",
                      gap: "6px",
                      flexWrap: "wrap",
                    }}
                  >
                    {onRandomizeAllColors && (
                      <button
                        type="button"
                        onClick={onRandomizeAllColors}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "5px",
                          padding: "4px 8px",
                          fontSize: "11px",
                          cursor: "pointer",
                          background: "var(--surface)",
                          border: "1px solid var(--border)",
                          borderRadius: "4px",
                          color: "var(--text)",
                          fontWeight: 500,
                        }}
                        title="Randomize header colors for all tables in this schema"
                      >
                        <Shuffle size={11} />
                        <span>Randomize all</span>
                      </button>
                    )}
                    {isPersonalColor && onResetTableColor && (
                      <button
                        type="button"
                        onClick={() => onResetTableColor(table.id)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "5px",
                          padding: "4px 8px",
                          fontSize: "11px",
                          cursor: "pointer",
                          background: "var(--surface)",
                          border: "1px solid var(--border)",
                          borderRadius: "4px",
                          color: "var(--muted)",
                          fontWeight: 500,
                        }}
                        title="Revert back to schema's canonical DBML color"
                      >
                        <RotateCcw size={11} />
                        <span>Reset</span>
                      </button>
                    )}
                    {isPersonalColor && onCommitTableColorToDbml && (
                      <button
                        type="button"
                        onClick={() => onCommitTableColorToDbml(table.id, table.color)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "5px",
                          padding: "4px 8px",
                          fontSize: "11px",
                          cursor: "pointer",
                          background: "var(--surface-subtle)",
                          border: "1px solid var(--border)",
                          borderRadius: "4px",
                          color: "var(--text)",
                          fontWeight: 500,
                        }}
                        title="Set as shared default header color in DBML for all users"
                      >
                        <Globe size={11} />
                        <span>Set DBML default</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Field View: In-place Edit Form or Delete Confirmation */}
            {field && editingFieldItem && (
              <div className="details-form-container">
                <FieldEditorForm
                  tableName={table.name}
                  tableId={table.id}
                  initialField={field}
                  initialRelationship={getFieldInitialRelationship(schema, table.id, field.name)}
                  existingFieldNames={table.fields.map((f) => f.name)}
                  tables={schema.tables}
                  onSave={(updatedField) => {
                    onUpdateField?.(table.id, field.name, updatedField);
                    setEditingFieldItem(null);
                  }}
                  onCancel={() => setEditingFieldItem(null)}
                />
              </div>
            )}

            {field && deletingFieldItem && (
              <div className="field-delete-confirm">
                <div className="delete-confirm-text">
                  <AlertTriangle size={15} className="delete-alert-icon" />
                  <span>
                    Delete field <strong>{field.name}</strong> from <strong>{table.name}</strong>? Foreign keys referencing this field will also be removed.
                  </span>
                </div>
                <div className="delete-confirm-actions">
                  <button
                    type="button"
                    className="button secondary small"
                    onClick={() => setDeletingFieldItem(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="button danger small"
                    onClick={() => {
                      onDeleteField?.(table.id, field.name);
                      setDeletingFieldItem(null);
                    }}
                  >
                    <Trash2 size={12} />
                    <span>Delete Field</span>
                  </button>
                </div>
              </div>
            )}

            {/* Table View: Delete Confirmation */}
            {!field && deletingTable && (
              <div className="field-delete-confirm">
                <div className="delete-confirm-text">
                  <AlertTriangle size={15} className="delete-alert-icon" />
                  <span>
                    Delete table <strong>{table.name}</strong>? All {table.fields.length} field(s) and connected relationships will also be removed.
                  </span>
                </div>
                <div className="delete-confirm-actions">
                  <button
                    type="button"
                    className="button secondary small"
                    onClick={() => setDeletingTable(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="button danger small"
                    onClick={() => {
                      onDeleteTable?.(table.id);
                      setDeletingTable(false);
                    }}
                  >
                    <Trash2 size={12} />
                    <span>Delete Table</span>
                  </button>
                </div>
              </div>
            )}

            {((!field && !deletingTable) || (field && !editingFieldItem && !deletingFieldItem)) && (
              <>
                <div className="detail-meta">
                  {field ? (
                    <>
                      <code>{field.type}</code>
                      <span>
                        in <strong>{table.name}</strong>
                        <button
                          type="button"
                          className="icon-button inline-copy-btn"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            verticalAlign: "middle",
                            marginLeft: "5px",
                            width: "18px",
                            height: "18px",
                            padding: 0,
                            borderRadius: "3px",
                            border: "none",
                            background: "transparent",
                            cursor: "pointer",
                            color: "var(--muted)",
                          }}
                          onClick={() => handleCopy(table.name, "field_parent_table_copy")}
                          title={copiedKey === "field_parent_table_copy" ? "Copied table name!" : `Copy table name "${table.name}"`}
                          aria-label={`Copy table name ${table.name}`}
                        >
                          {copiedKey === "field_parent_table_copy" ? (
                            <Check size={11} style={{ color: "var(--accent)" }} />
                          ) : (
                            <Copy size={11} />
                          )}
                        </button>
                      </span>
                    </>
                  ) : (
                    <>
                      <Table2 size={13} />
                      <span>{table.fields.length} fields</span>
                      <span>·</span>
                      <span>{table.schema}</span>
                    </>
                  )}
                </div>

                {field && (
                  <div className="field-badges">
                    {field.primaryKey && <span><KeyRound size={11} />Primary key</span>}
                    {foreignKeys.map((fk, idx) => (
                      <span
                        key={idx}
                        className="foreign-key-badge"
                        onClick={() => onNavigate(fk.targetTableId, fk.targetFieldName)}
                        title={`Foreign key referencing ${fk.targetTableName}.${fk.targetFieldName} (click to navigate)`}
                      >
                        <Link2 size={11} />Foreign key
                      </span>
                    ))}
                    {field.notNull && <span>Required</span>}
                    {field.unique && <span>Unique</span>}
                    {field.increment && <span>Auto increment</span>}
                  </div>
                )}

                {field?.defaultValue !== undefined && (
                  <p className="default-value">Default <code>{field.defaultValue}</code></p>
                )}

                <div className="detail-note">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <MessageSquareText size={13} />
                      {field ? "Field note" : "Table note"}
                    </span>
                    {canEditRemarks && !editingRemark && (
                      <button onClick={() => { setEditingRemark(true); setRemarkInput(currentRemark || (field ? field.note : table.note) || ""); }} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', padding: '2px', display: 'flex' }} title="Edit note">
                        <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                      </button>
                    )}
                  </div>
                  
                  {editingRemark ? (
                    <div style={{ marginTop: '8px' }}>
                      <textarea
                        autoFocus
                        value={remarkInput}
                        onChange={(e) => setRemarkInput(e.target.value)}
                        style={{ width: '100%', boxSizing: 'border-box', minHeight: '60px', padding: '8px', borderRadius: '4px', border: '1px solid var(--accent)', background: 'var(--surface)', color: 'var(--text)', fontSize: '13px', resize: 'vertical' }}
                        placeholder="Add your note here..."
                      />
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                        <button onClick={() => setEditingRemark(false)} style={{ background: 'none', border: '1px solid var(--border)', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', color: 'var(--text)' }}>Cancel</button>
                        <button onClick={() => { 
                          if (onRemarkChange && targetKey) onRemarkChange(field ? "field" : "table", targetKey, remarkInput);
                          setEditingRemark(false);
                        }} style={{ background: 'var(--accent)', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', color: 'white' }}>Save</button>
                      </div>
                    </div>
                  ) : (
                    <p>{currentRemark || (field ? field.note : table.note) || "No note yet."}</p>
                  )}
                </div>

                {/* Table View: Field Management Section */}
                {!field && (
                  <div className="table-fields-manager">
                    <div className="table-fields-header">
                      <div className="table-fields-header-left">
                        <span className="details-subtitle" style={{ margin: 0 }}>FIELDS</span>
                        <span className="fields-count-badge">{table.fields.length}</span>
                      </div>
                      {!isAddingField && !editingFieldItem && !deletingFieldItem && onAddField && (
                        <button
                          type="button"
                          className="add-field-trigger-btn"
                          onClick={() => {
                            setIsAddingField(true);
                            setEditingFieldItem(null);
                            setDeletingFieldItem(null);
                          }}
                          title="Add new field to this table"
                        >
                          <Plus size={12} />
                          <span>Add field</span>
                        </button>
                      )}
                    </div>

                    {isAddingField && onAddField && (
                      <div className="details-form-container">
                        <FieldEditorForm
                          tableName={table.name}
                          tableId={table.id}
                          existingFieldNames={table.fields.map((f) => f.name)}
                          tables={schema.tables}
                          onSave={(newField) => {
                            onAddField(table.id, newField);
                            setIsAddingField(false);
                          }}
                          onCancel={() => setIsAddingField(false)}
                        />
                      </div>
                    )}

                    {editingFieldItem && onUpdateField && (
                      <div className="details-form-container">
                        <FieldEditorForm
                          tableName={table.name}
                          tableId={table.id}
                          initialField={editingFieldItem}
                          initialRelationship={getFieldInitialRelationship(schema, table.id, editingFieldItem.name)}
                          existingFieldNames={table.fields.map((f) => f.name)}
                          tables={schema.tables}
                          onSave={(updatedField) => {
                            onUpdateField(table.id, editingFieldItem.name, updatedField);
                            setEditingFieldItem(null);
                          }}
                          onCancel={() => setEditingFieldItem(null)}
                        />
                      </div>
                    )}

                    {deletingFieldItem && onDeleteField && (
                      <div className="field-delete-confirm">
                        <div className="delete-confirm-text">
                          <AlertTriangle size={15} className="delete-alert-icon" />
                          <span>
                            Delete field <strong>{deletingFieldItem.name}</strong> from <strong>{table.name}</strong>? Foreign keys referencing this field will also be removed.
                          </span>
                        </div>
                        <div className="delete-confirm-actions">
                          <button
                            type="button"
                            className="button secondary small"
                            onClick={() => setDeletingFieldItem(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="button danger small"
                            onClick={() => {
                              onDeleteField(table.id, deletingFieldItem.name);
                              setDeletingFieldItem(null);
                            }}
                          >
                            <Trash2 size={12} />
                            <span>Delete Field</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {!isAddingField && !editingFieldItem && !deletingFieldItem && (
                      <div className="table-fields-list">
                        {table.fields.map((f) => {
                          const fFks = getFieldForeignKeys(schema, table.id, f.name);
                          const isFk = fFks.length > 0;
                          return (
                            <div
                              key={f.name}
                              className="table-field-row"
                              onClick={() => onInspect(table.id, f.name)}
                              title={isFk ? `Inspect ${f.name} (Foreign key referencing ${fFks.map((k) => `${k.targetTableName}.${k.targetFieldName}`).join(", ")})` : `Inspect ${f.name} (${f.type})`}
                            >
                              <div className="table-field-main">
                                <span className={`field-icon ${f.primaryKey ? "primary-key" : isFk ? "foreign-key" : ""}`}>
                                  {f.primaryKey ? <KeyRound size={11} /> : isFk ? <Link2 size={11} /> : <span className="field-dot" />}
                                </span>
                                <code>{f.name}</code>
                                {f.notNull && <span className="field-req-dot" title="Required">*</span>}
                                <span className="field-type-pill">{f.type}</span>
                              </div>
                            <div
                              className={`table-field-actions ${copiedKey === `list_field_${f.name}` ? "has-copied" : ""}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                className={`table-field-action-btn copy-btn ${copiedKey === `list_field_${f.name}` ? "is-copied" : ""}`}
                                onClick={() => handleCopy(f.name, `list_field_${f.name}`)}
                                title={copiedKey === `list_field_${f.name}` ? "Copied!" : `Copy field name "${f.name}"`}
                                aria-label={`Copy field name ${f.name}`}
                              >
                                {copiedKey === `list_field_${f.name}` ? (
                                  <Check size={11} style={{ color: "var(--accent)" }} />
                                ) : (
                                  <Copy size={11} />
                                )}
                              </button>
                              {onUpdateField && (
                                <button
                                  type="button"
                                  className="table-field-action-btn"
                                  onClick={() => setEditingFieldItem(f)}
                                  title={`Edit ${f.name}`}
                                  aria-label={`Edit ${f.name}`}
                                >
                                  <Pencil size={11} />
                                </button>
                              )}
                              {onDeleteField && (
                                <button
                                  type="button"
                                  className="table-field-action-btn delete-btn"
                                  onClick={() => setDeletingFieldItem(f)}
                                  title={`Delete ${f.name}`}
                                  aria-label={`Delete ${f.name}`}
                                >
                                  <Trash2 size={11} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      </div>
                    )}
                  </div>
                )}

                {field && (
                  <button className="text-button" onClick={() => onInspect(table.id)}>
                    View {table.name} table details <ArrowUpRight size={13} />
                  </button>
                )}
              </>
            )}

            {schema.relations.filter((item) =>
              [item.source, item.target].some((endpoint) =>
                endpoint.tableId === table.id && (!field || endpoint.fieldNames.includes(field.name))
              )
            ).map((item) => (
              <RelationDestinations key={item.id} relation={item} schema={schema} onNavigate={onNavigate} currentTableId={table.id} />
            ))}
          </>
        )}

        {relation && (() => {
          const sourceTable = schema.tables.find(
            (t) => t.id === relation.source.tableId || t.name.toLowerCase() === relation.source.tableId.toLowerCase()
          );
          const targetTable = schema.tables.find(
            (t) => t.id === relation.target.tableId || t.name.toLowerCase() === relation.target.tableId.toLowerCase()
          );
          const sourceField = sourceTable?.fields.find((f) => f.name === relation.source.fieldNames[0]);
          const targetField = targetTable?.fields.find((f) => f.name === relation.target.fieldNames[0]);
          const sourceCard = resolveCardinalityType(relation.source.cardinality, sourceField?.notNull);
          const targetCard = resolveCardinalityType(relation.target.cardinality, targetField?.notNull);

          let displaySource = { table: sourceTable, field: sourceField, card: sourceCard, endpoint: relation.source };
          let displayTarget = { table: targetTable, field: targetField, card: targetCard, endpoint: relation.target };

          // Swap display order so Parent (One) is always on the left, Child (Many) is on the right
          if (sourceCard.startsWith("many") && targetCard.startsWith("one")) {
            const temp = displaySource;
            displaySource = displayTarget;
            displayTarget = temp;
          }

          return (
            <>
              <div className="relation-header-tags">
                <button
                  type="button"
                  className="relation-endpoint-badge"
                  onClick={() => onNavigate(displaySource.endpoint.tableId, displaySource.endpoint.fieldNames[0])}
                  title={`Jump to ${displaySource.table ? displayTableName(displaySource.table) : displaySource.endpoint.tableId}.${displaySource.endpoint.fieldNames[0] || ""}`}
                >
                  <code className="relation-table-code">{displaySource.table ? displayTableName(displaySource.table) : displaySource.endpoint.tableId}</code>
                  <span className="relation-field-name">
                    <span className="relation-field-dot" />
                    {displaySource.endpoint.fieldNames.join(", ")}
                  </span>
                </button>
                <span className="relation-flow-arrow" aria-hidden="true">→</span>
                <button
                  type="button"
                  className="relation-endpoint-badge"
                  onClick={() => onNavigate(displayTarget.endpoint.tableId, displayTarget.endpoint.fieldNames[0])}
                  title={`Jump to ${displayTarget.table ? displayTableName(displayTarget.table) : displayTarget.endpoint.tableId}.${displayTarget.endpoint.fieldNames[0] || ""}`}
                >
                  <code className="relation-table-code">{displayTarget.table ? displayTableName(displayTarget.table) : displayTarget.endpoint.tableId}</code>
                  <span className="relation-field-name">
                    <span className="relation-field-dot" />
                    {displayTarget.endpoint.fieldNames.join(", ")}
                  </span>
                </button>
              </div>
              <div className="detail-meta">
                <span>{cardinalityLabel(displaySource.card)}</span>
                <span>→</span>
                <span>{cardinalityLabel(displayTarget.card)}</span>
              </div>

              {isDeletingRelation ? (
                <div className="relation-delete-confirm-box">
                  <div className="delete-confirm-message">
                    <AlertTriangle size={15} className="delete-confirm-icon" />
                    <span>
                      Disconnect relationship between <strong>{sourceTable?.name || relation.source.tableId}</strong> and <strong>{targetTable?.name || relation.target.tableId}</strong>?
                    </span>
                  </div>
                  <p className="delete-confirm-subtext">This removes the reference constraint from DBML.</p>
                  <div className="delete-confirm-actions">
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={() => setIsDeletingRelation(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="button danger small"
                      onClick={() => {
                        onDeleteRelation?.(relation);
                        setIsDeletingRelation(false);
                      }}
                    >
                      <Trash2 size={12} />
                      <span>Confirm Disconnect</span>
                    </button>
                  </div>
                </div>
              ) : isEditingRelation ? (
                <form
                  className="relation-reconnect-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!reconnectTargetTable || !reconnectTargetField) return;
                    const finalSourceName = sourceTable ? sourceTable.name : (relation.source.tableId.split("::")[1] || relation.source.tableId);
                    const finalSourceField = sourceField ? sourceField.name : (relation.source.fieldNames[0] || "");
                    onReconnectRelation?.(relation, {
                      sourceTable: finalSourceName,
                      sourceField: finalSourceField,
                      targetTable: reconnectTargetTable,
                      targetField: reconnectTargetField,
                      type: reconnectType,
                    });
                    setIsEditingRelation(false);
                  }}
                >
                  <div className="relation-reconnect-header">
                    <h4>Reconnect Relationship</h4>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => setIsEditingRelation(false)}
                      title="Cancel"
                      aria-label="Cancel reconnect"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  <div className="form-group">
                    <label>Source Column (Origin)</label>
                    <div className="reconnect-endpoint-display">
                      <code>
                        {sourceTable ? displayTableName(sourceTable) : relation.source.tableId}.{sourceField?.name || relation.source.fieldNames[0]}
                      </code>
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="reconnect-cardinality-select">Relationship Cardinality</label>
                    <select
                      id="reconnect-cardinality-select"
                      className="form-control form-select"
                      value={reconnectType}
                      onChange={(e) => setReconnectType(e.target.value as ">" | "<" | "-" | "<>")}
                    >
                      <option value="-">One-to-one ( - )</option>
                      <option value="<">One-to-many ( &lt; )</option>
                      <option value=">">Many-to-one ( &gt; )</option>
                      <option value="<>">Many-to-many ( &lt;&gt; )</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="reconnect-target-table">Target Table</label>
                    <select
                      id="reconnect-target-table"
                      className="form-control"
                      value={reconnectTargetTable}
                      onChange={(e) => {
                        const newTblName = e.target.value;
                        setReconnectTargetTable(newTblName);
                        const t = schema.tables.find(
                          (tbl) => tbl.name.toLowerCase() === newTblName.toLowerCase()
                        );
                        if (t && t.fields.length > 0) {
                          const pk = t.fields.find((f) => f.primaryKey);
                          setReconnectTargetField(pk ? pk.name : t.fields[0].name);
                        }
                      }}
                    >
                      {schema.tables.map((tbl) => (
                        <option key={tbl.id} value={tbl.name}>
                          {displayTableName(tbl)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="reconnect-target-field">Target Column</label>
                    <select
                      id="reconnect-target-field"
                      className="form-control"
                      value={reconnectTargetField}
                      onChange={(e) => setReconnectTargetField(e.target.value)}
                    >
                      {(() => {
                        const t = schema.tables.find(
                          (tbl) => tbl.name.toLowerCase() === reconnectTargetTable.toLowerCase()
                        );
                        return (t?.fields || []).map((f) => (
                          <option key={f.name} value={f.name}>
                            {f.name} ({f.type}){f.primaryKey ? " [PK]" : ""}
                          </option>
                        ));
                      })()}
                    </select>
                  </div>

                  <div className="field-editor-actions">
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={() => setIsEditingRelation(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="button primary small">
                      <Check size={13} />
                      <span>Save Connection</span>
                    </button>
                  </div>
                </form>
              ) : null}
              <RelationDestinations relation={relation} schema={schema} onNavigate={onNavigate} />
            </>
          );
        })()}
      </div>
    </aside>
  );
}

function RelationDestinations({
  relation,
  schema,
  onNavigate,
  currentTableId
}: {
  relation: SchemaRelation;
  schema: DiagramSchema;
  onNavigate: (id: string, fieldName?: string) => void;
  currentTableId?: string;
}) {
  const otherEndpoint = currentTableId
    ? (relation.source.tableId === currentTableId ? relation.target : relation.source)
    : relation.target;
  const otherTable = schema.tables.find((item) => item.id === otherEndpoint.tableId);
  const otherTableName = otherTable ? otherTable.name : (otherEndpoint.tableId.split("::")[1] || otherEndpoint.tableId);

  return (
    <div className="relation-destinations">
      <span className="details-subtitle">
        Connected: <code>{otherTableName}</code>
      </span>
      {[relation.source, relation.target].map((endpoint, index) => {
        const table = schema.tables.find((item) => item.id === endpoint.tableId);
        const primaryField = endpoint.fieldNames[0];
        return (
          <button
            key={index}
            onClick={() => onNavigate(endpoint.tableId, primaryField)}
            aria-label={`Jump to ${table?.name || endpoint.tableId}.${primaryField || ""}`}
            title={`Jump to ${table?.name || endpoint.tableId}.${primaryField || ""}`}
          >
            {index === 0 ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
            <span>
              <strong>{table ? displayTableName(table) : endpoint.tableId}</strong>
              <small>{endpoint.fieldNames.join(", ")}</small>
            </span>
            <ChevronRight size={13} />
          </button>
        );
      })}
    </div>
  );
}
