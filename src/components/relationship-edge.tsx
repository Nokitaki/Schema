"use client";

import { memo, useEffect, useRef, useState } from "react";
import { BaseEdge, EdgeToolbar, getSmoothStepPath, useReactFlow, useViewport, type Edge, type EdgeProps } from "@xyflow/react";
import { Play } from "lucide-react";
import type { SchemaRelation } from "@/lib/schema";

export type RelationshipData = {
  relation: SchemaRelation;
  sourceName: string;
  targetName: string;
  visibilityZoom: number;
  jumpZoom: number;
  onNavigate: (tableId: string) => void;
  onJumpZoomChange?: (zoom: number) => void;
};
export type RelationshipFlowEdge = Edge<RelationshipData, "relationship">;

export const RelationshipEdge = memo(function RelationshipEdge(props: EdgeProps<RelationshipFlowEdge>) {
  const { id, data, sourceX, sourceY, targetX, targetY, selected } = props;
  const { zoom } = useViewport();
  const { screenToFlowPosition } = useReactFlow();
  const [hovered, setHovered] = useState(false);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (leaveTimer.current) clearTimeout(leaveTimer.current); }, []);
  if (!data) return null;

  const selfLink = props.source === props.target;
  const [normalPath, centerX, centerY] = getSmoothStepPath({ ...props, borderRadius: 14, offset: 24 });
  const loopX = Math.max(sourceX, targetX) + 76;
  const path = selfLink
    ? `M ${sourceX} ${sourceY} C ${loopX} ${sourceY - 32}, ${loopX} ${targetY + 32}, ${targetX} ${targetY}`
    : normalPath;
  const enter = () => { if (leaveTimer.current) clearTimeout(leaveTimer.current); setHovered(true); };
  const leave = () => { leaveTimer.current = setTimeout(() => setHovered(false), 200); };
  const visible = (hovered || selected) && zoom * 100 + 0.5 >= data.visibilityZoom;
  const active = hovered || selected;

  return <>
    <g
      style={{ cursor: "pointer" }}
      onMouseEnter={(event) => { setAnchor(screenToFlowPosition({ x: event.clientX, y: event.clientY })); enter(); }}
      onMouseMove={(event) => { setAnchor(screenToFlowPosition({ x: event.clientX, y: event.clientY })); enter(); }}
      onMouseLeave={leave}
    >
      <BaseEdge id={id} path={path} interactionWidth={28} style={{ stroke: active ? "#24745d" : data.relation.color ?? "#92a99f", strokeWidth: active ? 2.6 : 1.5 }} />
      <text className="edge-cardinality" x={sourceX + (props.sourcePosition === "right" ? 14 : -14)} y={sourceY - 8} textAnchor="middle">{data.relation.source.cardinality}</text>
      <text className="edge-cardinality" x={targetX + (props.targetPosition === "right" ? 14 : -14)} y={targetY - 8} textAnchor="middle">{data.relation.target.cardinality}</text>
    </g>
    <EdgeToolbar edgeId={id} x={anchor?.x ?? (selfLink ? loopX : centerX)} y={anchor?.y ?? centerY} isVisible={visible}>
      <div className="edge-navigation nodrag nopan" onMouseEnter={enter} onMouseLeave={leave} onFocus={enter} onBlur={leave} aria-label="Jump along relationship">
        <button title={`Jump to ${data.sourceName} (${data.jumpZoom}% zoom)`} aria-label={`Jump to ${data.sourceName} at ${data.jumpZoom}% zoom`} onClick={(event) => { event.stopPropagation(); data.onNavigate(props.source); }}><Play size={12} className="play-back" fill="currentColor" aria-hidden="true" /><span>{data.sourceName}</span></button>
        <span className="edge-navigation-divider" />
        <button title={`Jump to ${data.targetName} (${data.jumpZoom}% zoom)`} aria-label={`Jump to ${data.targetName} at ${data.jumpZoom}% zoom`} onClick={(event) => { event.stopPropagation(); data.onNavigate(props.target); }}><span>{data.targetName}</span><Play size={12} fill="currentColor" aria-hidden="true" /></button>
        {data.onJumpZoomChange && (
          <>
            <span className="edge-navigation-divider" />
            <div className="edge-zoom-control" title="Zoom percentage when jumping to table">
              <label htmlFor={`edge-zoom-${id}`} className="sr-only">Jump zoom percentage</label>
              <select
                id={`edge-zoom-${id}`}
                value={data.jumpZoom}
                onChange={(e) => {
                  e.stopPropagation();
                  data.onJumpZoomChange?.(Number(e.target.value));
                }}
                className="edge-zoom-select"
                aria-label="Set zoom percentage for jump"
              >
                {[25, 50, 75, 100, 125, 150, 200].map((z) => (
                  <option key={z} value={z}>{z}%</option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>
    </EdgeToolbar>
  </>;
});
