"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  BookOpen,
  Search,
  Plus,
  Copy,
  Check,
  RefreshCw,
  MessageSquare,
  Lock,
  Tag,
  ExternalLink,
  Table as TableIcon,
  Trash2,
  Send,
  Sparkles,
  Bot,
  Layers,
  FileCode2,
  Code2,
  Calendar,
  User,
  Info,
  X,
  Image as ImageIcon,
} from "lucide-react";
import type { CatalogItemRecord, CatalogCommentRecord } from "@/lib/db";
import { ConfirmDialog } from "./confirm-dialog";


interface CatalogViewProps {
  currentUser?: any;
  currentSchemaId?: string;
  onNavigateToTable?: (tableId: string, fieldName?: string) => void;
}

// Lightweight Markdown Renderer supporting Images, Headings, Lists, Bold, and Code Blocks
function renderMarkdown(content: string) {
  if (!content) return null;

  // Split lines
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeBuffer: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.trim().startsWith("```")) {
      if (inCodeBlock) {
        elements.push(
          <pre
            key={`code-${i}`}
            style={{
              background: "#030712",
              padding: "12px 16px",
              borderRadius: 8,
              border: "1px solid rgba(255, 255, 255, 0.1)",
              fontFamily: "var(--font-mono, monospace)",
              fontSize: "0.82rem",
              overflowX: "auto",
              color: "#38bdf8",
              margin: "10px 0",
            }}
          >
            <code>{codeBuffer.join("\n")}</code>
          </pre>
        );
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      continue;
    }

    // Markdown Image: ![alt](url)
    const imgMatch = line.match(/^!\[(.*?)\]\((.*?)\)/);
    if (imgMatch) {
      elements.push(
        <div key={`img-${i}`} style={{ margin: "14px 0", textAlign: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imgMatch[2]}
            alt={imgMatch[1] || "Catalog Image"}
            style={{
              maxWidth: "100%",
              maxHeight: 380,
              borderRadius: 8,
              border: "1px solid rgba(255, 255, 255, 0.15)",
              boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4)",
            }}
          />
          {imgMatch[1] && (
            <p style={{ margin: "6px 0 0", fontSize: "0.75rem", color: "#94a3b8", fontStyle: "italic" }}>
              {imgMatch[1]}
            </p>
          )}
        </div>
      );
      continue;
    }

    // Headings
    if (line.startsWith("### ")) {
      elements.push(
        <h4 key={`h3-${i}`} style={{ margin: "14px 0 6px", fontSize: "0.95rem", fontWeight: 700, color: "#f8fafc" }}>
          {line.replace("### ", "")}
        </h4>
      );
      continue;
    }
    if (line.startsWith("## ")) {
      elements.push(
        <h3 key={`h2-${i}`} style={{ margin: "18px 0 8px", fontSize: "1.05rem", fontWeight: 700, color: "#f8fafc" }}>
          {line.replace("## ", "")}
        </h3>
      );
      continue;
    }
    if (line.startsWith("# ")) {
      elements.push(
        <h2 key={`h1-${i}`} style={{ margin: "22px 0 10px", fontSize: "1.2rem", fontWeight: 700, color: "#f8fafc" }}>
          {line.replace("# ", "")}
        </h2>
      );
      continue;
    }

    // Bullet points
    if (line.trim().startsWith("- ") || line.trim().startsWith("* ")) {
      const text = line.trim().slice(2);
      elements.push(
        <li key={`li-${i}`} style={{ marginLeft: 20, marginBottom: 4, color: "#cbd5e1", fontSize: "0.85rem" }}>
          {formatInlineMarkdown(text)}
        </li>
      );
      continue;
    }

    // Empty line
    if (!line.trim()) {
      elements.push(<div key={`sp-${i}`} style={{ height: 6 }} />);
      continue;
    }

    // Paragraph
    elements.push(
      <p key={`p-${i}`} style={{ margin: "6px 0", color: "#cbd5e1", fontSize: "0.85rem", lineHeight: 1.6 }}>
        {formatInlineMarkdown(line)}
      </p>
    );
  }

  return <>{elements}</>;
}

// Inline formatting: bold, italic, inline code
function formatInlineMarkdown(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={index}
          style={{
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "0.78rem",
            background: "rgba(255, 255, 255, 0.08)",
            padding: "1px 5px",
            borderRadius: 4,
            color: "#38bdf8",
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={index} style={{ color: "#f8fafc", fontWeight: 600 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return (
        <em key={index} style={{ color: "#cbd5e1" }}>
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}

export function CatalogView({
  currentUser,
  currentSchemaId,
  onNavigateToTable,
}: CatalogViewProps) {
  const [items, setItems] = useState<CatalogItemRecord[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedItemDetails, setSelectedItemDetails] = useState<
    (CatalogItemRecord & { private_note?: string; comments: CatalogCommentRecord[] }) | null
  >(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [loading, setLoading] = useState(true);
  const [activeNotesTab, setActiveNotesTab] = useState<"team" | "private">("team");

  // Private note state
  const [privateNoteText, setPrivateNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false);

  // Comments state
  const [newCommentText, setNewCommentText] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  // Copilot sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  // Copy SQL state
  const [copiedSql, setCopiedSql] = useState(false);

  // New Recipe Modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("General");
  const [newTags, setNewTags] = useState("");
  const [newTables, setNewTables] = useState("");
  const [newFields, setNewFields] = useState("");
  const [newSql, setNewSql] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [creatingItem, setCreatingItem] = useState(false);
  const [recipeToDelete, setRecipeToDelete] = useState<{ id: string; title: string } | null>(null);
  const [isDeletingRecipe, setIsDeletingRecipe] = useState(false);


  // Load catalog items
  const loadItems = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/catalog");
      if (res.ok) {
        const data = await res.json();
        setItems(data);
        if (data.length > 0 && !selectedItemId) {
          setSelectedItemId(data[0].id);
        }
      }
    } catch (e) {
      console.error("Failed to load catalog items:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, []);

  // Fetch full details when selected item changes
  useEffect(() => {
    if (!selectedItemId) {
      setSelectedItemDetails(null);
      return;
    }

    let active = true;
    fetch(`/api/catalog/${selectedItemId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setSelectedItemDetails(data);
          setPrivateNoteText(data.private_note || "");
        }
      })
      .catch((err) => console.error("Failed to fetch catalog details:", err));

    return () => {
      active = false;
    };
  }, [selectedItemId]);

  // Categories list
  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    items.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [items]);

  // Filter items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(q);
        const matchesDesc = item.description.toLowerCase().includes(q);
        const matchesSql = item.sql_query.toLowerCase().includes(q);
        const matchesTables = item.involved_tables.some((t) => t.toLowerCase().includes(q));
        const matchesTags = item.tags.some((t) => t.toLowerCase().includes(q));
        if (!matchesTitle && !matchesDesc && !matchesSql && !matchesTables && !matchesTags) {
          return false;
        }
      }
      return true;
    });
  }, [items, selectedCategory, searchQuery]);

  // Copy SQL
  const handleCopySql = () => {
    if (!selectedItemDetails?.sql_query) return;
    navigator.clipboard.writeText(selectedItemDetails.sql_query);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  // Save private scratchpad note
  const handleSavePrivateNote = async () => {
    if (!selectedItemId) return;
    setSavingNote(true);
    try {
      const res = await fetch(`/api/catalog/${selectedItemId}/note`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: privateNoteText }),
      });
      if (res.ok) {
        setNoteSavedFeedback(true);
        setTimeout(() => setNoteSavedFeedback(false), 2000);
        // Refresh items list to reflect note badge
        loadItems();
      }
    } catch (e) {
      console.error("Failed to save private note:", e);
    } finally {
      setSavingNote(false);
    }
  };

  // Post team comment
  const handlePostComment = async () => {
    if (!selectedItemId || !newCommentText.trim()) return;
    setPostingComment(true);
    try {
      const res = await fetch(`/api/catalog/${selectedItemId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: newCommentText.trim() }),
      });
      if (res.ok) {
        const newCom = await res.json();
        setSelectedItemDetails((curr) =>
          curr ? { ...curr, comments: [...(curr.comments || []), newCom] } : curr
        );
        setNewCommentText("");
        loadItems();
      }
    } catch (e) {
      console.error("Failed to post comment:", e);
    } finally {
      setPostingComment(false);
    }
  };

  // Sync to repo for Copilot
  const handleSyncToRepo = async () => {
    setIsSyncing(true);
    setSyncStatus(null);
    try {
      const res = await fetch("/api/catalog/sync", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setSyncStatus(`Successfully synced ${data.files?.length || 0} files to catalog/ for Microsoft Copilot.`);
        setTimeout(() => setSyncStatus(null), 5000);
      } else {
        setSyncStatus(data.error || "Failed to sync catalog files");
      }
    } catch (e) {
      console.error("Sync error:", e);
      setSyncStatus("Network error syncing files");
    } finally {
      setIsSyncing(false);
    }
  };

  // Create new recipe
  const handleCreateRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSql.trim()) return;

    setCreatingItem(true);
    try {
      const payload = {
        title: newTitle.trim(),
        category: newCategory.trim() || "General",
        tags: newTags.split(",").map((s) => s.trim()).filter(Boolean),
        involved_tables: newTables.split(",").map((s) => s.trim()).filter(Boolean),
        involved_fields: newFields.split(",").map((s) => s.trim()).filter(Boolean),
        description: newDesc.trim(),
        sql_query: newSql.trim(),
        public_notes: newNotes.trim(),
        schema_id: currentSchemaId || null,
      };

      const res = await fetch("/api/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const created = await res.json();
        setShowNewModal(false);
        // Reset form
        setNewTitle("");
        setNewCategory("General");
        setNewTags("");
        setNewTables("");
        setNewFields("");
        setNewSql("");
        setNewDesc("");
        setNewNotes("");
        // Reload and select
        await loadItems();
        setSelectedItemId(created.id);
      }
    } catch (e) {
      console.error("Error creating recipe:", e);
    } finally {
      setCreatingItem(false);
    }
  };

  // Delete recipe
  const handleDeleteRecipe = (id: string, title?: string) => {
    setRecipeToDelete({ id, title: title || "this recipe" });
  };

  const confirmDeleteRecipe = async () => {
    if (!recipeToDelete) return;
    try {
      setIsDeletingRecipe(true);
      const res = await fetch(`/api/catalog/${recipeToDelete.id}`, { method: "DELETE" });
      if (res.ok) {
        setSelectedItemId(null);
        setRecipeToDelete(null);
        loadItems();
      }
    } catch (e) {
      console.error("Error deleting catalog recipe:", e);
    } finally {
      setIsDeletingRecipe(false);
    }
  };


  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "#0b0f17", color: "#f1f5f9" }}>
      {/* Top Header / Sync Bar */}
      <div
        style={{
          padding: "16px 24px",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          background: "linear-gradient(180deg, rgba(30, 41, 59, 0.4) 0%, rgba(15, 23, 42, 0.2) 100%)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 36,
              height: 36,
              borderRadius: 8,
              background: "linear-gradient(135deg, rgba(37, 99, 235, 0.25), rgba(56, 189, 248, 0.25))",
              border: "1px solid rgba(56, 189, 248, 0.4)",
              color: "#38bdf8",
            }}
          >
            <BookOpen size={20} />
          </span>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700, color: "#f8fafc" }}>
              Query Catalog & Knowledge Base
            </h2>
            <p style={{ margin: 0, fontSize: "0.82rem", color: "#94a3b8" }}>
              Operational query recipes, business logic rules, and Microsoft Copilot Chat Knowledge Base
            </p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {/* Sync to Repo Button (Copilot Integration) */}
          <button
            onClick={handleSyncToRepo}
            disabled={isSyncing}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 14px",
              background: "rgba(56, 189, 248, 0.12)",
              border: "1px solid rgba(56, 189, 248, 0.35)",
              borderRadius: 8,
              color: "#38bdf8",
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: isSyncing ? "not-allowed" : "pointer",
            }}
            title="Writes all recipes to catalog/*.md and .github/copilot-instructions.md so Microsoft Copilot can answer questions using @workspace"
          >
            <RefreshCw size={14} className={isSyncing ? "spin" : ""} />
            {isSyncing ? "Syncing..." : "Sync to Repo for Copilot"}
          </button>

          {/* New Recipe Button */}
          <button
            onClick={() => setShowNewModal(true)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 14px",
              background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
              border: "1px solid rgba(255, 255, 255, 0.15)",
              borderRadius: 8,
              color: "#ffffff",
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: "pointer",
              boxShadow: "0 2px 8px rgba(37, 99, 235, 0.3)",
            }}
          >
            <Plus size={15} />
            New Recipe
          </button>
        </div>
      </div>

      {/* Sync Status Toast Banner */}
      {syncStatus && (
        <div
          style={{
            padding: "8px 24px",
            background: "rgba(34, 197, 94, 0.15)",
            borderBottom: "1px solid rgba(34, 197, 94, 0.3)",
            color: "#4ade80",
            fontSize: "0.82rem",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Sparkles size={14} />
          <span>{syncStatus}</span>
        </div>
      )}

      {/* Main Split Layout: Left Catalog Sidebar & Right Recipe Detail */}
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        {/* Left Sidebar: Filters & Cards List */}
        <div
          style={{
            width: 360,
            borderRight: "1px solid rgba(255, 255, 255, 0.08)",
            display: "flex",
            flexDirection: "column",
            background: "rgba(15, 23, 42, 0.4)",
          }}
        >
          {/* Search Box */}
          <div style={{ padding: "14px 16px", borderBottom: "1px solid rgba(255, 255, 255, 0.08)" }}>
            <div style={{ position: "relative" }}>
              <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#64748b" }} />
              <input
                type="text"
                placeholder="Search recipes, SQL, tables..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: "100%",
                  padding: "7px 12px 7px 32px",
                  background: "rgba(0, 0, 0, 0.35)",
                  border: "1px solid rgba(255, 255, 255, 0.12)",
                  borderRadius: 8,
                  color: "#f8fafc",
                  fontSize: "0.82rem",
                  outline: "none",
                }}
              />
            </div>

            {/* Category Pills */}
            <div style={{ display: "flex", gap: 6, marginTop: 10, overflowX: "auto", paddingBottom: 4 }}>
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: "3px 10px",
                    background: selectedCategory === cat ? "rgba(99, 102, 241, 0.25)" : "rgba(255, 255, 255, 0.04)",
                    color: selectedCategory === cat ? "#ffffff" : "#94a3b8",
                    border: selectedCategory === cat ? "1px solid rgba(99, 102, 241, 0.4)" : "1px solid rgba(255, 255, 255, 0.08)",
                    borderRadius: 14,
                    fontSize: "0.75rem",
                    fontWeight: selectedCategory === cat ? 600 : 400,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Recipes List */}
          <div style={{ flex: 1, overflowY: "auto", padding: "12px 14px" }}>
            {loading ? (
              <div style={{ padding: 24, textAlign: "center", color: "#64748b", fontSize: "0.85rem" }}>
                Loading catalog recipes...
              </div>
            ) : filteredItems.length === 0 ? (
              <div style={{ padding: 24, textAlign: "center", color: "#64748b", fontSize: "0.85rem" }}>
                No catalog recipes match your filters.
              </div>
            ) : (
              filteredItems.map((item) => {
                const isSelected = selectedItemId === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedItemId(item.id)}
                    style={{
                      padding: "12px 14px",
                      marginBottom: 8,
                      borderRadius: 8,
                      background: isSelected ? "rgba(99, 102, 241, 0.15)" : "rgba(255, 255, 255, 0.02)",
                      border: isSelected ? "1px solid rgba(99, 102, 241, 0.4)" : "1px solid rgba(255, 255, 255, 0.06)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.background = "rgba(255, 255, 255, 0.05)";
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.background = "rgba(255, 255, 255, 0.02)";
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                      <h4 style={{ margin: 0, fontSize: "0.88rem", fontWeight: 600, color: isSelected ? "#ffffff" : "#e2e8f0", lineHeight: 1.3 }}>
                        {item.title}
                      </h4>
                      {item.has_user_note && (
                        <span title="You have a private note on this recipe" style={{ color: "#fbbf24" }}>
                          <Lock size={12} />
                        </span>
                      )}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                      <span
                        style={{
                          fontSize: "0.7rem",
                          padding: "2px 6px",
                          borderRadius: 4,
                          background: "rgba(56, 189, 248, 0.12)",
                          color: "#38bdf8",
                          border: "1px solid rgba(56, 189, 248, 0.25)",
                        }}
                      >
                        {item.category}
                      </span>

                      {item.involved_tables.slice(0, 2).map((tbl) => (
                        <span
                          key={tbl}
                          style={{
                            fontSize: "0.7rem",
                            padding: "2px 6px",
                            borderRadius: 4,
                            background: "rgba(255, 255, 255, 0.05)",
                            color: "#94a3b8",
                          }}
                        >
                          {tbl}
                        </span>
                      ))}

                      {item.involved_tables.length > 2 && (
                        <span style={{ fontSize: "0.7rem", color: "#64748b" }}>
                          +{item.involved_tables.length - 2}
                        </span>
                      )}
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, fontSize: "0.75rem", color: "#64748b" }}>
                      <span>{new Date(item.updated_at).toLocaleDateString()}</span>
                      {Number(item.comment_count || 0) > 0 && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                          <MessageSquare size={11} /> {item.comment_count}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Selected Recipe Details */}
        <div style={{ flex: 1, overflowY: "auto", padding: "24px 32px" }}>
          {!selectedItemDetails ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", color: "#64748b" }}>
              <BookOpen size={40} style={{ opacity: 0.4, marginBottom: 12 }} />
              <p style={{ margin: 0, fontSize: "0.95rem" }}>Select a recipe from the catalog to view details</p>
            </div>
          ) : (
            <div>
              {/* Recipe Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, borderBottom: "1px solid rgba(255, 255, 255, 0.08)", paddingBottom: 18 }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <span
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        padding: "3px 8px",
                        borderRadius: 6,
                        background: "rgba(56, 189, 248, 0.15)",
                        color: "#38bdf8",
                        border: "1px solid rgba(56, 189, 248, 0.35)",
                      }}
                    >
                      {selectedItemDetails.category}
                    </span>
                    <span style={{ fontSize: "0.78rem", color: "#64748b" }}>ID: {selectedItemDetails.id}</span>
                  </div>
                  <h1 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 700, color: "#f8fafc", letterSpacing: "-0.01em" }}>
                    {selectedItemDetails.title}
                  </h1>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    onClick={() => handleDeleteRecipe(selectedItemDetails.id, selectedItemDetails.title)}
                    style={{
                      background: "rgba(239, 68, 68, 0.1)",
                      border: "1px solid rgba(239, 68, 68, 0.25)",
                      borderRadius: 6,
                      padding: "6px 10px",
                      color: "#f87171",
                      fontSize: "0.78rem",
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                    title="Delete recipe"
                  >
                    <Trash2 size={13} />
                    Delete
                  </button>
                </div>
              </div>

              {/* Involved Tables & Tags Bar */}
              <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "12px 0", flexWrap: "wrap", borderBottom: "1px solid rgba(255, 255, 255, 0.04)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <TableIcon size={14} style={{ color: "#a855f7" }} />
                  <span style={{ fontSize: "0.8rem", color: "#94a3b8" }}>Involved Tables:</span>
                  {selectedItemDetails.involved_tables.length === 0 ? (
                    <span style={{ fontSize: "0.8rem", color: "#64748b" }}>None</span>
                  ) : (
                    selectedItemDetails.involved_tables.map((tbl) => (
                      <button
                        key={tbl}
                        onClick={() => onNavigateToTable?.(tbl)}
                        style={{
                          background: "rgba(168, 85, 247, 0.12)",
                          border: "1px solid rgba(168, 85, 247, 0.3)",
                          color: "#c084fc",
                          padding: "2px 8px",
                          borderRadius: 4,
                          fontSize: "0.78rem",
                          fontFamily: "var(--font-mono, monospace)",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                        title={`View ${tbl} in ERD diagram`}
                      >
                        {tbl}
                        <ExternalLink size={10} />
                      </button>
                    ))
                  )}
                </div>

                {selectedItemDetails.tags.length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Tag size={13} style={{ color: "#64748b" }} />
                    {selectedItemDetails.tags.map((tag) => (
                      <span
                        key={tag}
                        style={{
                          background: "rgba(255, 255, 255, 0.05)",
                          color: "#94a3b8",
                          padding: "1px 6px",
                          borderRadius: 4,
                          fontSize: "0.72rem",
                        }}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* SQL Query Section */}
              <div style={{ margin: "20px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Code2 size={16} style={{ color: "#38bdf8" }} />
                    <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 600, color: "#f8fafc" }}>
                      SQL Query Recipe
                    </h3>
                  </div>
                  <button
                    onClick={handleCopySql}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "5px 12px",
                      background: copiedSql ? "rgba(34, 197, 94, 0.2)" : "rgba(255, 255, 255, 0.08)",
                      border: copiedSql ? "1px solid #22c55e" : "1px solid rgba(255, 255, 255, 0.15)",
                      borderRadius: 6,
                      color: copiedSql ? "#4ade80" : "#ffffff",
                      fontSize: "0.78rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {copiedSql ? <Check size={13} /> : <Copy size={13} />}
                    {copiedSql ? "Copied SQL!" : "Copy SQL"}
                  </button>
                </div>

                <div
                  style={{
                    background: "#030712",
                    borderRadius: 8,
                    border: "1px solid rgba(255, 255, 255, 0.1)",
                    overflow: "hidden",
                  }}
                >
                  <pre
                    style={{
                      margin: 0,
                      padding: "16px",
                      fontFamily: "var(--font-mono, monospace)",
                      fontSize: "0.84rem",
                      lineHeight: 1.5,
                      color: "#38bdf8",
                      overflowX: "auto",
                    }}
                  >
                    <code>{selectedItemDetails.sql_query}</code>
                  </pre>
                </div>
              </div>

              {/* Description & Business Logic */}
              <div style={{ margin: "24px 0" }}>
                <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem", fontWeight: 600, color: "#f8fafc" }}>
                  Objective & Business Logic Rules
                </h3>
                <div
                  style={{
                    background: "rgba(255, 255, 255, 0.02)",
                    border: "1px solid rgba(255, 255, 255, 0.06)",
                    borderRadius: 8,
                    padding: "16px 20px",
                  }}
                >
                  {renderMarkdown(selectedItemDetails.description)}
                </div>
              </div>

              {/* Public Team Notes */}
              {selectedItemDetails.public_notes && (
                <div style={{ margin: "24px 0" }}>
                  <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem", fontWeight: 600, color: "#f8fafc" }}>
                    Public Team Guidelines
                  </h3>
                  <div
                    style={{
                      background: "rgba(56, 189, 248, 0.04)",
                      border: "1px solid rgba(56, 189, 248, 0.15)",
                      borderRadius: 8,
                      padding: "14px 18px",
                    }}
                  >
                    {renderMarkdown(selectedItemDetails.public_notes)}
                  </div>
                </div>
              )}

              {/* Dual Notes Section: Public Team Comments vs Private Personal Scratchpad */}
              <div style={{ marginTop: 32, borderTop: "1px solid rgba(255, 255, 255, 0.08)", paddingTop: 20 }}>
                {/* Notes Navigation Tabs */}
                <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
                  <button
                    onClick={() => setActiveNotesTab("team")}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "6px 14px",
                      background: activeNotesTab === "team" ? "rgba(99, 102, 241, 0.2)" : "transparent",
                      border: activeNotesTab === "team" ? "1px solid rgba(99, 102, 241, 0.4)" : "1px solid rgba(255, 255, 255, 0.08)",
                      color: activeNotesTab === "team" ? "#ffffff" : "#94a3b8",
                      borderRadius: 6,
                      fontSize: "0.82rem",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <MessageSquare size={14} />
                    Team Comments ({selectedItemDetails.comments?.length || 0})
                  </button>

                  <button
                    onClick={() => setActiveNotesTab("private")}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "6px 14px",
                      background: activeNotesTab === "private" ? "rgba(234, 179, 8, 0.18)" : "transparent",
                      border: activeNotesTab === "private" ? "1px solid rgba(234, 179, 8, 0.4)" : "1px solid rgba(255, 255, 255, 0.08)",
                      color: activeNotesTab === "private" ? "#fbbf24" : "#94a3b8",
                      borderRadius: 6,
                      fontSize: "0.82rem",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <Lock size={14} />
                    Private Scratchpad (Only You Can See)
                  </button>
                </div>

                {/* Team Comments Panel */}
                {activeNotesTab === "team" ? (
                  <div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
                      {(selectedItemDetails.comments || []).length === 0 ? (
                        <p style={{ margin: 0, fontSize: "0.82rem", color: "#64748b", fontStyle: "italic" }}>
                          No team comments on this recipe yet.
                        </p>
                      ) : (
                        selectedItemDetails.comments.map((com) => (
                          <div
                            key={com.id}
                            style={{
                              background: "rgba(255, 255, 255, 0.03)",
                              border: "1px solid rgba(255, 255, 255, 0.06)",
                              borderRadius: 8,
                              padding: "10px 14px",
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                              <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "#cbd5e1" }}>
                                {com.user_name || "Team Member"}
                              </span>
                              <span style={{ fontSize: "0.72rem", color: "#64748b" }}>
                                {new Date(com.created_at).toLocaleString()}
                              </span>
                            </div>
                            <div style={{ fontSize: "0.84rem", color: "#e2e8f0" }}>{com.comment}</div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* New Comment Input */}
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        type="text"
                        placeholder="Write a team comment..."
                        value={newCommentText}
                        onChange={(e) => setNewCommentText(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handlePostComment()}
                        style={{
                          flex: 1,
                          padding: "8px 12px",
                          background: "rgba(0, 0, 0, 0.35)",
                          border: "1px solid rgba(255, 255, 255, 0.12)",
                          borderRadius: 8,
                          color: "#f8fafc",
                          fontSize: "0.82rem",
                          outline: "none",
                        }}
                      />
                      <button
                        onClick={handlePostComment}
                        disabled={postingComment || !newCommentText.trim()}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "8px 14px",
                          background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
                          border: "none",
                          borderRadius: 8,
                          color: "#ffffff",
                          fontSize: "0.82rem",
                          fontWeight: 600,
                          cursor: postingComment || !newCommentText.trim() ? "not-allowed" : "pointer",
                        }}
                      >
                        <Send size={13} />
                        Post
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Private User Scratchpad Panel */
                  <div
                    style={{
                      background: "rgba(234, 179, 8, 0.04)",
                      border: "1px solid rgba(234, 179, 8, 0.2)",
                      borderRadius: 8,
                      padding: "16px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <Lock size={14} style={{ color: "#fbbf24" }} />
                        <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "#fde68a" }}>
                          Personal Scratchpad
                        </span>
                        <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                          (Supports Markdown &amp; Images via <code>![alt](url)</code>)
                        </span>
                      </div>

                      <button
                        onClick={handleSavePrivateNote}
                        disabled={savingNote}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "5px 12px",
                          background: noteSavedFeedback ? "rgba(34, 197, 94, 0.2)" : "rgba(234, 179, 8, 0.2)",
                          border: noteSavedFeedback ? "1px solid #22c55e" : "1px solid rgba(234, 179, 8, 0.4)",
                          color: noteSavedFeedback ? "#4ade80" : "#fbbf24",
                          borderRadius: 6,
                          fontSize: "0.78rem",
                          fontWeight: 600,
                          cursor: savingNote ? "not-allowed" : "pointer",
                        }}
                      >
                        {noteSavedFeedback ? <Check size={13} /> : <Lock size={13} />}
                        {savingNote ? "Saving..." : noteSavedFeedback ? "Saved!" : "Save Private Note"}
                      </button>
                    </div>

                    <textarea
                      rows={5}
                      placeholder="Write your private notes, query drafts, or embed images (![diagram](https://...)). Only you can view this note."
                      value={privateNoteText}
                      onChange={(e) => setPrivateNoteText(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 12px",
                        background: "rgba(0, 0, 0, 0.4)",
                        border: "1px solid rgba(255, 255, 255, 0.1)",
                        borderRadius: 6,
                        color: "#f8fafc",
                        fontSize: "0.82rem",
                        fontFamily: "inherit",
                        resize: "vertical",
                        outline: "none",
                        lineHeight: 1.5,
                      }}
                    />

                    {/* Live Preview if images or markdown present */}
                    {privateNoteText.includes("![") && (
                      <div style={{ marginTop: 12, borderTop: "1px solid rgba(255, 255, 255, 0.08)", paddingTop: 10 }}>
                        <span style={{ fontSize: "0.75rem", color: "#94a3b8", display: "block", marginBottom: 6 }}>
                          Live Preview:
                        </span>
                        {renderMarkdown(privateNoteText)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* New Recipe Modal */}
      {showNewModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.75)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
            padding: 20,
          }}
        >
          <div
            style={{
              background: "#111827",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              borderRadius: 12,
              width: "100%",
              maxWidth: 620,
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "24px",
              boxShadow: "0 20px 40px rgba(0, 0, 0, 0.6)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <BookOpen size={18} style={{ color: "#38bdf8" }} />
                <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700, color: "#f8fafc" }}>
                  Create New Catalog Recipe
                </h3>
              </div>
              <button
                onClick={() => setShowNewModal(false)}
                style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateRecipe} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#94a3b8", marginBottom: 4 }}>
                  Recipe Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. How to query repeat tickets in 30 days"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    background: "rgba(0, 0, 0, 0.35)",
                    border: "1px solid rgba(255, 255, 255, 0.12)",
                    borderRadius: 6,
                    color: "#f8fafc",
                    fontSize: "0.82rem",
                  }}
                />
              </div>

              <div style={{ display: "flex", gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#94a3b8", marginBottom: 4 }}>
                    Category
                  </label>
                  <input
                    type="text"
                    placeholder="Status Mapping, Reconciliation, etc."
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      background: "rgba(0, 0, 0, 0.35)",
                      border: "1px solid rgba(255, 255, 255, 0.12)",
                      borderRadius: 6,
                      color: "#f8fafc",
                      fontSize: "0.82rem",
                    }}
                  />
                </div>

                <div style={{ flex: 1 }}>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#94a3b8", marginBottom: 4 }}>
                    Tags (comma separated)
                  </label>
                  <input
                    type="text"
                    placeholder="repeat, snow, incident"
                    value={newTags}
                    onChange={(e) => setNewTags(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      background: "rgba(0, 0, 0, 0.35)",
                      border: "1px solid rgba(255, 255, 255, 0.12)",
                      borderRadius: 6,
                      color: "#f8fafc",
                      fontSize: "0.82rem",
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#94a3b8", marginBottom: 4 }}>
                  Involved Tables (comma separated)
                </label>
                <input
                  type="text"
                  placeholder="incident, sys_user"
                  value={newTables}
                  onChange={(e) => setNewTables(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    background: "rgba(0, 0, 0, 0.35)",
                    border: "1px solid rgba(255, 255, 255, 0.12)",
                    borderRadius: 6,
                    color: "#f8fafc",
                    fontSize: "0.82rem",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#94a3b8", marginBottom: 4 }}>
                  SQL Query *
                </label>
                <textarea
                  rows={6}
                  required
                  placeholder="SELECT ... FROM ... WHERE ..."
                  value={newSql}
                  onChange={(e) => setNewSql(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    background: "rgba(0, 0, 0, 0.35)",
                    border: "1px solid rgba(255, 255, 255, 0.12)",
                    borderRadius: 6,
                    color: "#38bdf8",
                    fontFamily: "var(--font-mono, monospace)",
                    fontSize: "0.82rem",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#94a3b8", marginBottom: 4 }}>
                  Objective &amp; Description (Markdown / Images supported)
                </label>
                <textarea
                  rows={4}
                  placeholder="Explains the purpose, logic, and gotchas. You can include images via ![alt](url)."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    background: "rgba(0, 0, 0, 0.35)",
                    border: "1px solid rgba(255, 255, 255, 0.12)",
                    borderRadius: 6,
                    color: "#f8fafc",
                    fontSize: "0.82rem",
                  }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  style={{
                    padding: "8px 16px",
                    background: "rgba(255, 255, 255, 0.06)",
                    border: "1px solid rgba(255, 255, 255, 0.12)",
                    borderRadius: 6,
                    color: "#cbd5e1",
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingItem}
                  style={{
                    padding: "8px 18px",
                    background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
                    border: "none",
                    borderRadius: 6,
                    color: "#ffffff",
                    fontSize: "0.82rem",
                    fontWeight: 600,
                    cursor: creatingItem ? "not-allowed" : "pointer",
                  }}
                >
                  {creatingItem ? "Saving..." : "Create Recipe"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={!!recipeToDelete}
        title="Delete Recipe"
        message={
          <>
            Are you sure you want to delete <strong>{recipeToDelete?.title}</strong>? This action cannot be undone.
          </>
        }
        confirmLabel="Delete Recipe"
        cancelLabel="Cancel"
        variant="danger"
        loading={isDeletingRecipe}
        onConfirm={confirmDeleteRecipe}
        onCancel={() => setRecipeToDelete(null)}
      />
    </div>
  );
}
