"use client";

import { memo, useEffect, useRef, useState } from "react";
import { BaseEdge, EdgeToolbar, getSmoothStepPath, useReactFlow, useViewport, type Edge, type EdgeProps } from "@xyflow/react";
import { Play } from "lucide-react";
import type { CardinalityType, RelationshipNotation, SchemaRelation } from "@/lib/schema";
import { cardinalityLabel } from "@/lib/schema";

export type RelationshipData = {
  relation: SchemaRelation;
  sourceName: string;
  targetName: string;
  sourceColor?: string;
  targetColor?: string;
  sourceCardinalityType: CardinalityType;
  targetCardinalityType: CardinalityType;
  relationshipNotation?: RelationshipNotation;
  visibilityZoom: number;
  jumpZoom: number;
  onNavigate: (tableId: string) => void;
  onJumpZoomChange?: (zoom: number) => void;
};
export type RelationshipFlowEdge = Edge<RelationshipData, "relationship">;

export function CrowsFootMarker({
  x,
  y,
  position,
  type,
  color,
  strokeWidth = 1.8,
}: {
  x: number;
  y: number;
  position: "left" | "right" | "top" | "bottom";
  type: CardinalityType;
  color: string;
  strokeWidth?: number;
}) {
  const dx = position === "right" ? 1 : -1;
  const label = cardinalityLabel(type);

  return (
    <g
      className="crowsfoot-marker"
      pointerEvents="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={label}
    >
      <title>{label}</title>
      {type === "one-mandatory" && (
        <>
          <line x1={x + 6 * dx} y1={y - 7} x2={x + 6 * dx} y2={y + 7} />
          <line x1={x + 12 * dx} y1={y - 7} x2={x + 12 * dx} y2={y + 7} />
        </>
      )}
      {type === "one-optional" && (
        <>
          <line x1={x + 6 * dx} y1={y - 7} x2={x + 6 * dx} y2={y + 7} />
          <circle cx={x + 15 * dx} cy={y} r={4.5} fill="#ffffff" />
        </>
      )}
      {type === "many-mandatory" && (
        <>
          <path d={`M ${x} ${y - 7} L ${x + 12 * dx} ${y} L ${x} ${y + 7}`} fill="none" />
          <line x1={x + 16 * dx} y1={y - 7} x2={x + 16 * dx} y2={y + 7} />
        </>
      )}
      {type === "many-optional" && (
        <>
          <path d={`M ${x} ${y - 7} L ${x + 12 * dx} ${y} L ${x} ${y + 7}`} fill="none" />
          <circle cx={x + 18 * dx} cy={y} r={4.5} fill="#ffffff" />
        </>
      )}
      {type === "many" && (
        <path d={`M ${x} ${y - 7} L ${x + 12 * dx} ${y} L ${x} ${y + 7}`} fill="none" />
      )}
      {type === "one" && (
        <line x1={x + 8 * dx} y1={y - 7} x2={x + 8 * dx} y2={y + 7} />
      )}
    </g>
  );
}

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

  // Use table header colors when active (clicked or hovered)
  const sourceColor = data.sourceColor || "#24745d";
  const targetColor = data.targetColor || data.sourceColor || "#24745d";
  const isSameColor = sourceColor.toLowerCase() === targetColor.toLowerCase();
  const gradId = `link-grad-${id.replace(/[^a-zA-Z0-9-_]/g, "_")}`;

  const activeStroke = isSameColor ? sourceColor : `url(#${gradId})`;
  const strokeColor = active ? activeStroke : (data.relation.color ?? "#92a99f");
  const sourceMarkerColor = active ? sourceColor : (data.relation.color ?? "#92a99f");
  const targetMarkerColor = active ? targetColor : (data.relation.color ?? "#92a99f");
  const useCrowsFoot = data.relationshipNotation !== "numeric";

  // Dynamically position table buttons based on their actual physical positions on the canvas
  const sourceIsLeft = sourceX <= targetX;
  const leftTable = sourceIsLeft
    ? { id: props.source, name: data.sourceName, color: sourceColor }
    : { id: props.target, name: data.targetName, color: targetColor };
  const rightTable = sourceIsLeft
    ? { id: props.target, name: data.targetName, color: targetColor }
    : { id: props.source, name: data.sourceName, color: sourceColor };

  return <>
    <defs>
      {active && !isSameColor && (
        <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1={sourceX} y1={sourceY} x2={targetX} y2={targetY}>
          <stop offset="0%" stopColor={sourceColor} />
          <stop offset="100%" stopColor={targetColor} />
        </linearGradient>
      )}
    </defs>
    <g
      style={{ cursor: "pointer" }}
      onMouseEnter={(event) => { setAnchor(screenToFlowPosition({ x: event.clientX, y: event.clientY })); enter(); }}
      onMouseMove={(event) => { setAnchor(screenToFlowPosition({ x: event.clientX, y: event.clientY })); enter(); }}
      onMouseLeave={leave}
    >
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={28}
        style={{
          stroke: strokeColor,
          strokeWidth: active ? 2.8 : 1.5,
          filter: active ? "drop-shadow(0 1px 3px rgba(0,0,0,0.18))" : undefined
        }}
      />
      {useCrowsFoot ? (
        <>
          <CrowsFootMarker x={sourceX} y={sourceY} position={props.sourcePosition} type={data.sourceCardinalityType} color={sourceMarkerColor} strokeWidth={active ? 2.6 : 1.8} />
          <CrowsFootMarker x={targetX} y={targetY} position={props.targetPosition} type={data.targetCardinalityType} color={targetMarkerColor} strokeWidth={active ? 2.6 : 1.8} />
        </>
      ) : (
        <>
          <text className="edge-cardinality" fill={active ? sourceMarkerColor : undefined} x={sourceX + (props.sourcePosition === "right" ? 14 : -14)} y={sourceY - 8} textAnchor="middle">{data.relation.source.cardinality}</text>
          <text className="edge-cardinality" fill={active ? targetMarkerColor : undefined} x={targetX + (props.targetPosition === "right" ? 14 : -14)} y={targetY - 8} textAnchor="middle">{data.relation.target.cardinality}</text>
        </>
      )}
    </g>
    <EdgeToolbar edgeId={id} x={anchor?.x ?? (selfLink ? loopX : centerX)} y={anchor?.y ?? centerY} isVisible={visible}>
      <div className="edge-navigation nodrag nopan" onMouseEnter={enter} onMouseLeave={leave} onFocus={enter} onBlur={leave} aria-label="Jump along relationship">
        <button title={`Jump to ${leftTable.name} (${data.jumpZoom}% zoom)`} aria-label={`Jump to ${leftTable.name} at ${data.jumpZoom}% zoom`} onClick={(event) => { event.stopPropagation(); data.onNavigate(leftTable.id); }}><Play size={12} className="play-back" fill="currentColor" aria-hidden="true" /><span>{leftTable.name}</span></button>
        <span className="edge-navigation-divider" />
        <button title={`Jump to ${rightTable.name} (${data.jumpZoom}% zoom)`} aria-label={`Jump to ${rightTable.name} at ${data.jumpZoom}% zoom`} onClick={(event) => { event.stopPropagation(); data.onNavigate(rightTable.id); }}><span>{rightTable.name}</span><Play size={12} fill="currentColor" aria-hidden="true" /></button>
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
