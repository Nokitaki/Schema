"use client";

import CodeMirror from "@uiw/react-codemirror";
import { StreamLanguage } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Check, FileCode2, Play, X } from "lucide-react";
import type { ParseError } from "@/lib/schema";

const language = StreamLanguage.define({
  startState: () => ({ blockComment: false, triple: false }),
  token(stream, state) {
    if (state.blockComment) { if (stream.skipTo("*/")) { stream.match("*/"); state.blockComment = false; } else stream.skipToEnd(); return "comment"; }
    if (state.triple) { if (stream.skipTo("'''")) { stream.match("'''"); state.triple = false; } else stream.skipToEnd(); return "string"; }
    if (stream.eatSpace()) return null;
    if (stream.match("//")) { stream.skipToEnd(); return "comment"; }
    if (stream.match("/*")) { state.blockComment = true; return "comment"; }
    if (stream.match("'''")) { state.triple = true; return "string"; }
    if (stream.match(/'(?:[^'\\]|\\.)*'/) || stream.match(/"(?:[^"\\]|\\.)*"/) || stream.match(/`[^`]*`/)) return "string";
    if (stream.match(/#[\da-fA-F]{3,6}\b/)) return "color";
    if (stream.match(/\b(Table|TableGroup|TablePartial|Enum|Ref|Project|Note|indexes|as)\b/i)) return "keyword";
    if (stream.match(/\b(pk|ref|note|headercolor|not null|unique|default|increment|primary key)\b/i)) return "attributeName";
    if (stream.match(/\b(integer|int|uuid|varchar|text|timestamp|decimal|boolean|char|date|float|bigint)\b/i)) return "typeName";
    if (stream.match(/\b\d+\b/)) return "number";
    stream.next(); return null;
  },
});
const highlight = HighlightStyle.define([
  { tag: tags.keyword, color: "#8555a1" }, { tag: tags.string, color: "#39785d" },
  { tag: tags.comment, color: "#7c8781", fontStyle: "italic" }, { tag: tags.typeName, color: "#427e9e" },
  { tag: tags.attributeName, color: "#a46a36" }, { tag: tags.number, color: "#a46a36" },
]);
const theme = EditorView.theme({
  "&": { fontSize: "12px", height: "100%", backgroundColor: "#fbfcfa" },
  ".cm-content": { fontFamily: "var(--font-mono)", padding: "16px 0", caretColor: "#236953" },
  ".cm-line": { padding: "0 16px 0 8px", lineHeight: "1.8" },
  ".cm-gutters": { backgroundColor: "#fbfcfa", color: "#929d95", border: "none", minWidth: "40px" },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "#eff4ef" },
  ".cm-scroller": { overflow: "auto" },
  "&.cm-focused": { outline: "none" },
});
const extensions = [language, syntaxHighlighting(highlight), theme, EditorView.contentAttributes.of({ "aria-label": "DBML source", "data-testid": "dbml-editor" })];

export default function SourceEditor({ source, name, dirty, busy, error, onChange, onApply, onClose }: {
  source: string; name: string; dirty: boolean; busy: boolean; error: ParseError | null;
  onChange: (value: string) => void; onApply: () => void; onClose: () => void;
}) {
  return <section className="source-panel" aria-label="DBML editor">
    <div className="panel-heading"><span><FileCode2 size={15} /> <span className="truncate">{name}</span>{dirty && <i className="unsaved-dot" title="Unapplied changes" />}</span><button className="icon-button" onClick={onClose} aria-label="Close editor"><X size={16} /></button></div>
    <div className="editor-area"><CodeMirror value={source} onChange={onChange} extensions={extensions} height="100%" basicSetup={{ foldGutter: true, autocompletion: false, highlightActiveLine: true }} /></div>
    {error && <div className="parse-error" role="alert"><strong>{error.line ? `Line ${error.line}${error.column ? `:${error.column}` : ""}` : "Couldn’t read this DBML"}</strong><p>{error.message}</p><span>The diagram still shows your last valid schema.</span></div>}
    <div className="editor-footer"><span>{dirty ? "Unapplied changes" : <><Check size={13} /> In sync</>}</span><button className="button primary small" disabled={busy} onClick={onApply}><Play size={13} fill="currentColor" />{busy ? "Applying…" : "Apply changes"}</button></div>
  </section>;
}
