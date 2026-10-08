"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { BaseEdge, EdgeToolbar, getSmoothStepPath, useReactFlow, useViewport, type Edge, type EdgeProps } from "@xyflow/react";
import { Play } from "lucide-react";
import type { CardinalityType, RelationshipNotation, SchemaRelation } from "@/lib/schema";
import { cardinalityLabel } from "@/lib/schema";

export type RelationshipData = {
  relation: SchemaRelation;
  sourceName: string;
  targetName: string;
  sourceFieldName?: string;
  targetFieldName?: string;
  sourceColor?: string;
  targetColor?: string;
  sourceCardinalityType: CardinalityType;
  targetCardinalityType: CardinalityType;
  relationshipNotation?: RelationshipNotation;
  visibilityZoom: number;
  jumpZoom: number;
  onNavigate: (tableId: string, fieldName?: string) => void;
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
  const [predictedTarget, setPredictedTarget] = useState<"source" | "target">("target");
  const [displayAngle, setDisplayAngle] = useState<number>(0);
  const [isHoverCardOpen, setIsHoverCardOpen] = useState(false);
  const lastMouseRef = useRef<{ x: number; y: number } | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (leaveTimer.current) clearTimeout(leaveTimer.current); }, []);
  if (!data) return null;

  const selfLink = props.source === props.target;
  const [normalPath, centerX, centerY] = getSmoothStepPath({ ...props, borderRadius: 14, offset: 24 });
  const loopX = Math.max(sourceX, targetX) + 76;
  const path = selfLink
    ? `M ${sourceX} ${sourceY} C ${loopX} ${sourceY - 32}, ${loopX} ${targetY + 32}, ${targetX} ${targetY}`
    : normalPath;

  const applyAngle = (targetAngle: number) => {
    setDisplayAngle((curr) => {
      let diff = (targetAngle - curr) % 360;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      return curr + diff;
    });
  };

  const getLineType = useCallback((): "horizontal" | "vertical" | "mixed" => {
    const isHorizontal = Math.abs(sourceY - targetY) < 24;
    const isVertical = Math.abs(sourceX - targetX) < 24;
    if (isHorizontal) return "horizontal";
    if (isVertical) return "vertical";
    return "mixed";
  }, [sourceX, sourceY, targetX, targetY]);

  const getSegmentAngle = useCallback((dest: "source" | "target", pos?: { x: number; y: number } | null): number => {
    const lineType = getLineType();

    if (lineType === "vertical") {
      const vy = dest === "target" ? targetY - sourceY : sourceY - targetY;
      return vy >= 0 ? 90 : -90;
    }

    if (lineType === "horizontal") {
      const vx = dest === "target" ? targetX - sourceX : sourceX - targetX;
      return vx >= 0 ? 0 : 180;
    }

    // Mixed line: determine segment based on cursor position
    const currentPos = pos || anchor || { x: (sourceX + targetX) / 2, y: (sourceY + targetY) / 2 };
    const midX = (sourceX + targetX) / 2;

    const distToVerticalTrunk = Math.abs(currentPos.x - midX);
    const distToSourceArm = Math.abs(currentPos.y - sourceY);
    const distToTargetArm = Math.abs(currentPos.y - targetY);
    const minDistToArm = Math.min(distToSourceArm, distToTargetArm);

    // If cursor is on the vertical middle trunk
    if (distToVerticalTrunk < minDistToArm) {
      const vy = dest === "target" ? targetY - sourceY : sourceY - targetY;
      return vy >= 0 ? 90 : -90;
    }

    // Cursor is on a horizontal arm
    if (distToSourceArm <= distToTargetArm) {
      // Near source table
      const vx = dest === "target" ? midX - sourceX : sourceX - midX;
      return vx >= 0 ? 0 : 180;
    } else {
      // Near target table
      const vx = dest === "target" ? targetX - midX : midX - targetX;
      return vx >= 0 ? 0 : 180;
    }
  }, [getLineType, sourceX, sourceY, targetX, targetY, anchor]);

  const updateAngle = useCallback((dest: "source" | "target", pos?: { x: number; y: number } | null) => {
    const targetAngle = getSegmentAngle(dest, pos);
    applyAngle(targetAngle);
  }, [getSegmentAngle]);

  useEffect(() => {
    updateAngle(predictedTarget, anchor);
  }, [sourceX, sourceY, targetX, targetY, predictedTarget, anchor, updateAngle]);

  const enter = () => {
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    setHovered(true);
  };
  const leave = () => {
    leaveTimer.current = setTimeout(() => {
      setHovered(false);
      lastMouseRef.current = null;
      setIsHoverCardOpen(false);
    }, 200);
  };

  const handleMouseEnter = (event: React.MouseEvent) => {
    enter();
    const flowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    setAnchor(flowPos);
    lastMouseRef.current = { x: event.clientX, y: event.clientY };

    // Line division: split along distance to endpoints
    const distSource = Math.hypot(flowPos.x - sourceX, flowPos.y - sourceY);
    const distTarget = Math.hypot(flowPos.x - targetX, flowPos.y - targetY);
    const initial: "source" | "target" = distSource <= distTarget ? "target" : "source";
    setPredictedTarget(initial);
    updateAngle(initial, flowPos);
  };

  const handleMouseMove = (event: React.MouseEvent) => {
    enter();
    const flowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    setAnchor(flowPos);

    if (lastMouseRef.current) {
      const dx = event.clientX - lastMouseRef.current.x;
      const dy = event.clientY - lastMouseRef.current.y;
      const dist = Math.hypot(dx, dy);

      if (dist >= 2) {
        let nextTarget = predictedTarget;
        let moveAngle: number | null = null;

        if (Math.abs(dy) > Math.abs(dx)) {
          // Vertical motion dominates
          moveAngle = dy > 0 ? 90 : -90;
          nextTarget = dy > 0
            ? (targetY >= sourceY ? "target" : "source")
            : (targetY <= sourceY ? "target" : "source");
        } else {
          // Horizontal motion dominates
          moveAngle = dx > 0 ? 0 : 180;
          nextTarget = dx > 0
            ? (targetX >= sourceX ? "target" : "source")
            : (targetX <= sourceX ? "target" : "source");
        }

        if (nextTarget !== predictedTarget) {
          setPredictedTarget(nextTarget);
        }

        if (moveAngle !== null) {
          applyAngle(moveAngle);
        } else {
          updateAngle(nextTarget, flowPos);
        }

        lastMouseRef.current = { x: event.clientX, y: event.clientY };
      }
    } else {
      lastMouseRef.current = { x: event.clientX, y: event.clientY };
    }
  };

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

  const destTable = predictedTarget === "source"
    ? { id: props.source, name: data.sourceName, color: sourceColor, fieldName: data.sourceFieldName }
    : { id: props.target, name: data.targetName, color: targetColor, fieldName: data.targetFieldName };
  const destColor = destTable.color || "#24745d";

  const getDirectionInfo = (angle: number) => {
    const norm = ((Math.round(angle) % 360) + 360) % 360;
    if (norm === 90) return { label: "Down", arrow: "↓" };
    if (norm === 270) return { label: "Up", arrow: "↑" };
    if (norm === 180) return { label: "Left", arrow: "←" };
    return { label: "Right", arrow: "→" };
  };

  const dirInfo = getDirectionInfo(displayAngle);
  const isNearTop = (anchor?.y ?? centerY) < 70;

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
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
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
    <EdgeToolbar edgeId={id} x={anchor?.x ?? (selfLink ? loopX : centerX)} y={anchor?.y ?? centerY} isVisible={visible} style={{ zIndex: 10000 }}>
      <div className="edge-navigation nodrag nopan" onMouseEnter={enter} onMouseLeave={leave} onFocus={enter} onBlur={leave} aria-label="Jump along relationship">
        <button
          type="button"
          className="edge-play-btn"
          aria-label={`Jump ${dirInfo.label.toLowerCase()} to ${destTable.name}${destTable.fieldName ? ` (${destTable.fieldName})` : ""}`}
          style={{ color: destColor }}
          onMouseEnter={() => setIsHoverCardOpen(true)}
          onMouseLeave={() => setIsHoverCardOpen(false)}
          onFocus={() => setIsHoverCardOpen(true)}
          onBlur={() => setIsHoverCardOpen(false)}
          onClick={(event) => {
            event.stopPropagation();
            setIsHoverCardOpen(false);
            data.onNavigate(destTable.id, destTable.fieldName);
          }}
        >
          <Play
            size={13}
            fill="currentColor"
            style={{
              transform: `rotate(${displayAngle}deg)`,
              transition: "transform 0.16s cubic-bezier(0.4, 0, 0.2, 1)",
            }}
            aria-hidden="true"
          />
        </button>
        {isHoverCardOpen && (
          <div className={`edge-hover-card ${isNearTop ? "placement-bottom" : "placement-top"}`} role="tooltip">
            <div className="edge-hover-card-header">
              <span className="edge-hover-card-dir">
                <span>{dirInfo.arrow}</span> Jump {dirInfo.label}
              </span>
              <span className="edge-hover-card-zoom">{data.jumpZoom ?? 100}%</span>
            </div>
            <div className="edge-hover-card-body">
              <div className="edge-hover-card-table-row">
                <span className="edge-hover-card-dot" style={{ backgroundColor: destColor }} />
                <strong className="edge-hover-card-table-name">{destTable.name}</strong>
              </div>
              {destTable.fieldName && (
                <div className="edge-hover-card-field-row">
                  <span className="edge-hover-card-field-label">field:</span>
                  <code className="edge-hover-card-field-name">{destTable.fieldName}</code>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </EdgeToolbar>
  </>;
});
