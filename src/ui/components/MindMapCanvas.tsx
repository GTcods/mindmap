import { useCallback, useEffect, useRef, useState } from 'react';
import type { NodeId } from '../../domain/types';
import type { PositionedNode, SceneGraph } from '../../patterns/bridge/SceneGraph';

interface MindMapCanvasProps {
  scene: SceneGraph;
  selectedId: NodeId | null;
  editingId: NodeId | null;
  fitSignal: number;
  onSelect: (nodeId: NodeId | null) => void;
  onStartEdit: (nodeId: NodeId) => void;
  onCommitEdit: (nodeId: NodeId, text: string) => void;
  onCancelEdit: () => void;
  onMoveNode: (nodeId: NodeId, newParentId: NodeId) => void;
  onToggleCollapse: (nodeId: NodeId) => void;
}

interface DragState {
  nodeId: NodeId;
  label: string;
  startClientX: number;
  startClientY: number;
  worldX: number;
  worldY: number;
  active: boolean;
}

export function MindMapCanvas({
  scene,
  selectedId,
  editingId,
  fitSignal,
  onSelect,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onMoveNode,
  onToggleCollapse,
}: MindMapCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState({ x: 180, y: 320 });
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const panOriginRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const [drag, setDrag] = useState<DragState | null>(null);
  const [hoverTargetId, setHoverTargetId] = useState<NodeId | null>(null);
  const [inlineDraft, setInlineDraft] = useState('');

  const fitToView = useCallback(() => {
    const el = wrapperRef.current;
    if (!el || scene.nodes.length === 0) {
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const padding = 72;
    const contentW = Math.max(scene.bounds.width, 200);
    const contentH = Math.max(scene.bounds.height, 140);
    const nextZoom = Math.min(
      1.15,
      Math.max(0.4, Math.min((rect.width - padding * 2) / contentW, (rect.height - padding * 2) / contentH)),
    );
    const centerX = (scene.bounds.minX + scene.bounds.maxX) / 2;
    const centerY = (scene.bounds.minY + scene.bounds.maxY) / 2;
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({
      x: Math.round(rect.width / 2 - centerX * nextZoom),
      y: Math.round(rect.height / 2 - centerY * nextZoom),
    });
  }, [scene.bounds, scene.nodes.length]);

  useEffect(() => {
    fitToView();
    // Re-fit only when fitSignal changes (initial mount, template load, layout change)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitSignal]);

  useEffect(() => {
    if (editingId) {
      const target = scene.nodes.find((n) => n.id === editingId);
      setInlineDraft(target?.text ?? '');
    }
  }, [editingId, scene.nodes]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = wrapperRef.current?.getBoundingClientRect();
      if (!rect) {
        return { x: 0, y: 0 };
      }
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom],
  );

  const findNodeAtWorldPoint = useCallback(
    (wx: number, wy: number, excludeId: NodeId): PositionedNode | null => {
      for (let i = scene.nodes.length - 1; i >= 0; i -= 1) {
        const node = scene.nodes[i];
        if (node.id === excludeId) {
          continue;
        }
        const halfW = node.width / 2 + 6;
        const halfH = node.height / 2 + 6;
        if (wx >= node.x - halfW && wx <= node.x + halfW && wy >= node.y - halfH && wy <= node.y + halfH) {
          return node;
        }
      }
      return null;
    },
    [scene.nodes],
  );

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) {
      return;
    }
    if ((e.target as HTMLElement).closest('[data-node-id]')) {
      return;
    }
    onSelect(null);
    if (editingId) {
      onCancelEdit();
    }
    setIsPanning(true);
    panOriginRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleNodePointerDown = (e: React.PointerEvent<SVGGElement>, node: PositionedNode) => {
    if (e.button !== 0 || editingId === node.id) {
      return;
    }
    e.stopPropagation();
    onSelect(node.id);
    if (node.depth === 0) {
      return;
    }
    const world = clientToWorld(e.clientX, e.clientY);
    setDrag({
      nodeId: node.id,
      label: node.text,
      startClientX: e.clientX,
      startClientY: e.clientY,
      worldX: world.x,
      worldY: world.y,
      active: false,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isPanning) {
      const dx = e.clientX - panOriginRef.current.x;
      const dy = e.clientY - panOriginRef.current.y;
      setPan({ x: panOriginRef.current.panX + dx, y: panOriginRef.current.panY + dy });
      return;
    }

    if (drag) {
      const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
      const active = drag.active || dist > 6;
      const world = clientToWorld(e.clientX, e.clientY);
      setDrag((prev) => (prev ? { ...prev, worldX: world.x, worldY: world.y, active } : null));
      if (active) {
        const hit = findNodeAtWorldPoint(world.x, world.y, drag.nodeId);
        setHoverTargetId(hit?.id ?? null);
      }
    }
  };

  const handlePointerUp = () => {
    if (isPanning) {
      setIsPanning(false);
    }
    if (drag) {
      if (drag.active && hoverTargetId && hoverTargetId !== drag.nodeId) {
        onMoveNode(drag.nodeId, hoverTargetId);
      }
      setDrag(null);
      setHoverTargetId(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) {
      return;
    }
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const nextZoom = Number(Math.min(2.2, Math.max(0.3, zoom * factor)).toFixed(3));
    const cursorX = e.clientX - rect.left;
    const cursorY = e.clientY - rect.top;
    const worldX = (cursorX - pan.x) / zoom;
    const worldY = (cursorY - pan.y) / zoom;
    setZoom(nextZoom);
    setPan({
      x: cursorX - worldX * nextZoom,
      y: cursorY - worldY * nextZoom,
    });
  };

  const adjustZoom = (delta: number) => {
    const el = wrapperRef.current;
    const nextZoom = Number(Math.min(2.2, Math.max(0.3, zoom + delta)).toFixed(2));
    if (!el) {
      setZoom(nextZoom);
      return;
    }
    const rect = el.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const wx = (cx - pan.x) / zoom;
    const wy = (cy - pan.y) / zoom;
    setZoom(nextZoom);
    setPan({ x: cx - wx * nextZoom, y: cy - wy * nextZoom });
  };

  const { theme } = scene;
  const draggedSource = drag?.active ? scene.nodes.find((n) => n.id === drag.nodeId) ?? null : null;

  return (
    <div
      ref={wrapperRef}
      className="canvas-wrapper"
      style={{ backgroundColor: theme.canvasBg }}
    >
      <svg
        className={`canvas-svg ${isPanning ? 'panning' : ''}`}
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
      >
        <defs>
          <pattern
            id="mindmap-dot-grid"
            width={24 * zoom}
            height={24 * zoom}
            patternUnits="userSpaceOnUse"
            x={pan.x % (24 * zoom)}
            y={pan.y % (24 * zoom)}
          >
            <circle cx={1.5} cy={1.5} r={1.2} fill={theme.gridColor} />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill="url(#mindmap-dot-grid)" />

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Edges */}
          {scene.edges.map((edge) => (
            <path
              key={edge.id}
              d={edge.path}
              fill="none"
              stroke={edge.color}
              strokeWidth={edge.strokeWidth}
              strokeOpacity={theme.edgeOpacity}
              strokeDasharray={edge.dashed ? '6 4' : undefined}
              strokeLinecap="round"
            />
          ))}

          {/* Nodes */}
          {scene.nodes.map((node) => {
            const isSelected = node.id === selectedId;
            const isRoot = node.depth === 0;
            const isNote = node.kind === 'note';
            const isDropTarget = drag?.active && hoverTargetId === node.id;
            const isBeingDragged = drag?.active && drag.nodeId === node.id;
            const isEditing = editingId === node.id;

            const fill = isRoot ? node.color : isNote ? theme.noteBg : theme.nodeBg;
            const textColor = isRoot ? theme.rootText : isNote ? theme.noteText : theme.nodeText;
            const strokeColor = isDropTarget
              ? node.isComposite
                ? '#10b981'
                : '#ef4444'
              : isSelected
                ? '#4f46e5'
                : node.color;
            const strokeWidth = isDropTarget ? 3 : isSelected ? 2.5 : 1.6;

            const x = node.x - node.width / 2;
            const y = node.y - node.height / 2;
            const hasChildren = scene.edges.some((e) => e.fromId === node.id) || node.hiddenChildCount > 0;

            return (
              <g
                key={node.id}
                data-node-id={node.id}
                style={{
                  cursor: isRoot ? 'pointer' : 'grab',
                  opacity: isBeingDragged ? 0.45 : 1,
                }}
                onPointerDown={(e) => handleNodePointerDown(e, node)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onStartEdit(node.id);
                }}
              >
                {isSelected && (
                  <rect
                    x={x - 4}
                    y={y - 4}
                    width={node.width + 8}
                    height={node.height + 8}
                    rx={theme.borderRadius + 3}
                    fill="none"
                    stroke="#4f46e5"
                    strokeOpacity={0.28}
                    strokeWidth={4}
                  />
                )}

                <rect
                  x={x}
                  y={y}
                  width={node.width}
                  height={node.height}
                  rx={isNote ? Math.min(8, theme.borderRadius) : theme.borderRadius}
                  fill={fill}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeDasharray={isNote ? '5 3' : undefined}
                />

                {!isRoot && !isNote && (
                  <rect
                    x={x + 6}
                    y={y + 8}
                    width={4}
                    height={node.height - 16}
                    rx={2}
                    fill={node.color}
                  />
                )}

                {isEditing ? (
                  <foreignObject x={x - 2} y={y - 2} width={node.width + 4} height={node.height + 4}>
                    <input
                      className="inline-node-input"
                      autoFocus
                      value={inlineDraft}
                      onChange={(e) => setInlineDraft(e.target.value)}
                      onBlur={() => onCommitEdit(node.id, inlineDraft)}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          onCommitEdit(node.id, inlineDraft);
                        } else if (e.key === 'Escape') {
                          onCancelEdit();
                        }
                      }}
                    />
                  </foreignObject>
                ) : (
                  <text
                    x={isRoot ? node.x : x + (isNote ? 14 : 18)}
                    y={node.y + 4.5}
                    textAnchor={isRoot ? 'middle' : 'start'}
                    fill={textColor}
                    fontSize={isRoot ? 14.5 : isNote ? 12 : 13}
                    fontWeight={isRoot ? 700 : isNote ? 500 : 600}
                    fontStyle={isNote ? 'italic' : 'normal'}
                  >
                    {isNote ? `✎ ${truncate(node.text, 24)}` : truncate(node.text, 26)}
                  </text>
                )}

                {node.isComposite && hasChildren && (
                  <g
                    transform={`translate(${x + node.width - 2}, ${node.y})`}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleCollapse(node.id);
                    }}
                  >
                    <circle
                      r={10}
                      fill={node.collapsed ? node.color : theme.nodeBg}
                      stroke={node.color}
                      strokeWidth={1.6}
                    />
                    <text
                      y={3.5}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={700}
                      fill={node.collapsed ? '#ffffff' : node.color}
                    >
                      {node.collapsed ? `+${node.hiddenChildCount}` : '−'}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Drag preview overlay */}
          {drag?.active && draggedSource && (
            <g pointerEvents="none">
              <line
                x1={draggedSource.x}
                y1={draggedSource.y}
                x2={drag.worldX}
                y2={drag.worldY}
                stroke="#4f46e5"
                strokeWidth={2}
                strokeDasharray="6 4"
              />
              <rect
                x={drag.worldX - 75}
                y={drag.worldY - 18}
                width={150}
                height={36}
                rx={10}
                fill="#4f46e5"
                fillOpacity={0.92}
              />
              <text
                x={drag.worldX}
                y={drag.worldY + 4}
                textAnchor="middle"
                fill="#ffffff"
                fontSize={12.5}
                fontWeight={600}
              >
                {truncate(drag.label, 18)}
              </text>
            </g>
          )}
        </g>
      </svg>

      <div className="canvas-hud">
        <button className="btn" onClick={() => adjustZoom(-0.15)} title="Zoom out">
          −
        </button>
        <span className="zoom-label">{Math.round(zoom * 100)}%</span>
        <button className="btn" onClick={() => adjustZoom(0.15)} title="Zoom in">
          +
        </button>
        <button className="btn" onClick={fitToView} title="Fit mind map to viewport">
          Fit
        </button>
      </div>

      <div className="canvas-hint">
        Double-click to edit · Drag node onto another to move · Tab: child · Enter: sibling · ⌘/Ctrl+Z: undo
      </div>
    </div>
  );
}

function truncate(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text;
  }
  return `${text.slice(0, maxChars - 1)}…`;
}
