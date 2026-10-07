"use client";

import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { KeyRound, Link2, MessageSquareText, Table2 } from "lucide-react";
import { handleId, headerTextColor, type SchemaTable } from "@/lib/schema";

export type TableNodeData = {
  table: SchemaTable;
  connectedFields: string[];
  showNotes: boolean;
  onInspect: (tableId: string, fieldName?: string) => void;
};
export type TableFlowNode = Node<TableNodeData, "table">;

export const TableNode = memo(function TableNode({ data, selected }: NodeProps<TableFlowNode>) {
  const { table, connectedFields, showNotes, onInspect } = data;
  return (
    <article className={`table-card ${selected ? "is-selected" : ""}`} aria-label={`${table.name} table`}>
      <header className="table-card-header" style={{ background: table.color, color: headerTextColor(table.color) }}>
        <div className="table-title"><Table2 size={16} aria-hidden="true" /><strong title={table.name}>{table.name}</strong></div>
        <div className="table-subtitle"><span>{table.schema}</span><span>{table.fields.length} fields</span></div>
      </header>
      <div className="table-fields">
        {table.fields.map((field) => {
          const connected = connectedFields.includes(field.name);
          return <div className="field-row" key={field.name}>
            <Handle type="source" position={Position.Left} id={handleId(field.name, "left")} className={connected ? "connected-port" : "quiet-port"} isConnectable={false} />
            <button className="field-content nodrag" onClick={(event) => { event.stopPropagation(); onInspect(table.id, field.name); }} aria-label={`Inspect ${table.name}.${field.name}`} title={`${field.type}${field.note ? ` — ${field.note}` : ""}`}>
              <span className={`field-icon ${field.primaryKey ? "primary-key" : ""}`}>
                {field.primaryKey ? <KeyRound size={12} aria-label="Primary key" /> : connected ? <Link2 size={12} aria-label="Relationship" /> : <span className="field-dot" />}
              </span>
              <span className="field-name">{field.name}{field.notNull && <span className="required-marker" title="Required">*</span>}</span>
              <span className="field-type">{field.type}</span>
              {field.note && <MessageSquareText className="field-note-icon" size={12} aria-label="Has note" />}
            </button>
            <Handle type="source" position={Position.Right} id={handleId(field.name, "right")} className={connected ? "connected-port" : "quiet-port"} isConnectable={false} />
          </div>;
        })}
      </div>
      {showNotes && table.note && <button className="table-note nodrag" onClick={(event) => { event.stopPropagation(); onInspect(table.id); }} aria-label={`Read ${table.name} table note`}>
        <MessageSquareText size={13} aria-hidden="true" /><span>{table.note}</span>
      </button>}
    </article>
  );
});
