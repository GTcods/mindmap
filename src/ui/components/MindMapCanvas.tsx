import { useCallback, useEffect, useRef, useState } from 'react';
import type { NodeId, NodeKind } from '../../domain/types';
import type { LiveDragOffset, LiveResizeState } from '../../patterns/bridge/LayoutEngine';
import type { PositionedNode, SceneGraph } from '../../patterns/bridge/SceneGraph';

interface MindMapCanvasProps {
  scene: SceneGraph;
  selectedId: NodeId | null;
  editingId: NodeId | null;
  fitSignal: number;
  hasCustomPositions: boolean;
  isDescendant: (ancestorId: NodeId, candidateId: NodeId) => boolean;
  onSelect: (nodeId: NodeId | null) => void;
  onStartEdit: (nodeId: NodeId) => void;
  onCommitEdit: (nodeId: NodeId, text: string) => void;
  onCancelEdit: () => void;
  onCreateNoteAt: (worldX: number, worldY: number) => void;
  onCreateIdeaAt: (worldX: number, worldY: number) => void;
  onDragPreview: (offset: LiveDragOffset | null) => void;
  onRepositionNode: (nodeId: NodeId, dx: number, dy: number) => void;
  onResizePreview: (state: LiveResizeState | null) => void;
  onResizeNode: (nodeId: NodeId, width: number, height: number) => void;
  onResetPositions: () => void;
  onMoveNode: (nodeId: NodeId, newParentId: NodeId) => void;
  onToggleCollapse: (nodeId: NodeId) => void;
}

interface ContextMenuState {
  clientX: number;
  clientY: number;
  worldX: number;
  worldY: number;
}

interface ResizeState {
  nodeId: NodeId;
  kind: NodeKind;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startWidth: number;
  startHeight: number;
  width: number;
  height: number;
}

interface DragState {
  nodeId: NodeId;
  parentId: NodeId | null;
  isRoot: boolean;
  isFloating: boolean;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  dx: number;
  dy: number;
  active: boolean;
}

export function MindMapCanvas({
  scene,
  selectedId,
  editingId,
  fitSignal,
  hasCustomPositions,
  isDescendant,
  onSelect,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onCreateNoteAt,
  onCreateIdeaAt,
  onDragPreview,
  onRepositionNode,
  onResizePreview,
  onResizeNode,
  onResetPositions,
  onMoveNode,
  onToggleCollapse,
}: MindMapCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState({ x: 180, y: 320 });
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const panOriginRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const [drag, setDrag] = useState<DragState | null>(null);
  const [resize, setResize] = useState<ResizeState | null>(null);
  const [hoverTargetId, setHoverTargetId] = useState<NodeId | null>(null);
  const [inlineDraft, setInlineDraft] = useState('');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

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

  useEffect(() => {
    if (!contextMenu) {
      return;
    }
    const close = (e: PointerEvent) => {
      if (contextMenuRef.current && contextMenuRef.current.contains(e.target as Node)) {
        return;
      }
      setContextMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
      }
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  const findDropTarget = useCallback(
    (
      wx: number,
      wy: number,
      draggedId: NodeId,
      currentParentId: NodeId | null,
      isFloating: boolean,
    ): PositionedNode | null => {
      for (let i = scene.nodes.length - 1; i >= 0; i -= 1) {
        const node = scene.nodes[i];
        if (
          node.id === draggedId ||
          (!isFloating && node.id === currentParentId) ||
          isDescendant(draggedId, node.id)
        ) {
          continue;
        }
        const halfW = node.width / 2 + 8;
        const halfH = node.height / 2 + 8;
        if (wx >= node.x - halfW && wx <= node.x + halfW && wy >= node.y - halfH && wy <= node.y + halfH) {
          return node;
        }
      }
      return null;
    },
    [isDescendant, scene.nodes],
  );

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    setContextMenu(null);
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
  };

  const handleBackgroundDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-node-id]')) {
      return;
    }
    setContextMenu(null);
    const world = clientToWorld(e.clientX, e.clientY);
    onCreateNoteAt(world.x, world.y);
  };

  const handleBackgroundContextMenu = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-node-id]')) {
      return;
    }
    e.preventDefault();
    const world = clientToWorld(e.clientX, e.clientY);
    setContextMenu({
      clientX: e.clientX,
      clientY: e.clientY,
      worldX: world.x,
      worldY: world.y,
    });
  };

  const handleNodePointerDown = (e: React.PointerEvent<SVGGElement>, node: PositionedNode) => {
    setContextMenu(null);
    if (e.button !== 0 || editingId === node.id) {
      return;
    }
    e.stopPropagation();
    onSelect(node.id);
    setDrag({
      nodeId: node.id,
      parentId: node.parentId,
      isRoot: node.depth === 0 && !node.floating,
      isFloating: node.floating,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      dx: 0,
      dy: 0,
      active: false,
    });
  };

  const handleResizePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    node: PositionedNode,
  ) => {
    if (e.button !== 0) {
      return;
    }
    e.stopPropagation();
    setContextMenu(null);
    onSelect(node.id);
    if (svgRef.current) {
      try {
        svgRef.current.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
    }
    setResize({
      nodeId: node.id,
      kind: node.kind,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWidth: node.width,
      startHeight: node.height,
      width: node.width,
      height: node.height,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (resize) {
      const dx = (e.clientX - resize.startClientX) / zoom;
      const dy = (e.clientY - resize.startClientY) / zoom;
      const minW = resize.kind === 'note' ? 104 : 100;
      const maxW = resize.kind === 'note' ? 380 : 440;
      const minH = resize.kind === 'note' ? 84 : 36;
      const maxH = resize.kind === 'note' ? 340 : 240;
      const nextWidth = Math.round(Math.min(maxW, Math.max(minW, resize.startWidth + dx)));
      const nextHeight = Math.round(Math.min(maxH, Math.max(minH, resize.startHeight + dy)));
      setResize((prev) => (prev ? { ...prev, width: nextWidth, height: nextHeight } : null));
      onResizePreview({ nodeId: resize.nodeId, width: nextWidth, height: nextHeight });
      return;
    }

    if (isPanning) {
      const dx = e.clientX - panOriginRef.current.x;
      const dy = e.clientY - panOriginRef.current.y;
      setPan({ x: panOriginRef.current.panX + dx, y: panOriginRef.current.panY + dy });
      return;
    }

    if (drag) {
      const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
      const justActivated = !drag.active && dist > 5;
      const active = drag.active || justActivated;
      if (justActivated && svgRef.current && !svgRef.current.hasPointerCapture(drag.pointerId)) {
        try {
          svgRef.current.setPointerCapture(drag.pointerId);
        } catch {
          // Ignore if pointer already released
        }
      }
      const dx = (e.clientX - drag.startClientX) / zoom;
      const dy = (e.clientY - drag.startClientY) / zoom;
      setDrag((prev) => (prev ? { ...prev, dx, dy, active } : null));
      if (active) {
        onDragPreview({ nodeId: drag.nodeId, dx, dy });
        if (!drag.isRoot) {
          const world = clientToWorld(e.clientX, e.clientY);
          const hit = findDropTarget(world.x, world.y, drag.nodeId, drag.parentId, drag.isFloating);
          setHoverTargetId(hit?.id ?? null);
        }
      }
    }
  };

  const finishInteraction = (e?: React.PointerEvent<SVGSVGElement>) => {
    if (e && svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    if (resize) {
      onResizePreview(null);
      if (resize.width !== resize.startWidth || resize.height !== resize.startHeight) {
        onResizeNode(resize.nodeId, resize.width, resize.height);
      }
      setResize(null);
    }
    if (isPanning) {
      setIsPanning(false);
    }
    if (drag) {
      onDragPreview(null);
      if (drag.active) {
        if (hoverTargetId && hoverTargetId !== drag.nodeId) {
          onMoveNode(drag.nodeId, hoverTargetId);
        } else {
          onRepositionNode(drag.nodeId, drag.dx, drag.dy);
        }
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
  const hoverTarget = drag?.active && hoverTargetId
    ? scene.nodes.find((n) => n.id === hoverTargetId) ?? null
    : null;

  return (
    <div
      ref={wrapperRef}
      className="canvas-wrapper"
      style={{ backgroundColor: theme.canvasBg }}
    >
      <svg
        ref={svgRef}
        className={`canvas-svg ${isPanning || drag?.active ? 'panning' : ''}`}
        style={resize ? { cursor: 'nwse-resize' } : undefined}
        onPointerDown={handleBackgroundPointerDown}
        onDoubleClick={handleBackgroundDoubleClick}
        onContextMenu={handleBackgroundContextMenu}
        onPointerMove={handlePointerMove}
        onPointerUp={finishInteraction}
        onPointerCancel={finishInteraction}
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
          <filter id="sticky-note-shadow" x="-15%" y="-15%" width="135%" height="140%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#713f12" floodOpacity="0.18" />
          </filter>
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
            const isRoot = node.depth === 0 && !node.floating;
            const isNote = node.kind === 'note';
            const isDropTarget = drag?.active && hoverTargetId === node.id;
            const isBeingDragged = drag?.active && drag.nodeId === node.id;
            const isEditing = editingId === node.id;

            const x = node.x - node.width / 2;
            const y = node.y - node.height / 2;

            if (isNote) {
              const fold = 16;
              const paperPath = `M ${x} ${y} H ${x + node.width} V ${y + node.height - fold} L ${x + node.width - fold} ${y + node.height} H ${x} Z`;
              const foldPath = `M ${x + node.width - fold} ${y + node.height} V ${y + node.height - fold} H ${x + node.width} Z`;
              const noteStroke = isDropTarget
                ? '#ef4444'
                : isSelected
                  ? '#4f46e5'
                  : '#eab308';
              const maxChars = Math.max(10, Math.floor((node.width - 22) / 7.1));
              const maxLines = Math.max(2, Math.floor((node.height - 28) / 18));
              const lines = wrapText(node.text, maxChars, maxLines);
              const ruleOffsets: number[] = [];
              for (let ry = 38; ry < node.height - 14; ry += 18) {
                ruleOffsets.push(ry);
              }

              return (
                <g
                  key={node.id}
                  data-node-id={node.id}
                  style={{
                    cursor: isBeingDragged ? 'grabbing' : 'grab',
                    opacity: isBeingDragged && hoverTarget ? 0.72 : 1,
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
                      rx={6}
                      fill="none"
                      stroke="#4f46e5"
                      strokeOpacity={0.32}
                      strokeWidth={4}
                    />
                  )}

                  <path
                    d={paperPath}
                    fill="#fef08a"
                    stroke={noteStroke}
                    strokeWidth={isDropTarget ? 3 : isSelected ? 2.4 : 1.4}
                    filter="url(#sticky-note-shadow)"
                  />

                  {/* Top sticky adhesive strip */}
                  <rect
                    x={x + 1}
                    y={y + 1}
                    width={node.width - 2}
                    height={14}
                    fill="#facc15"
                    fillOpacity={0.42}
                  />

                  {/* Subtle ruled paper lines */}
                  {ruleOffsets.map((offset) => (
                    <line
                      key={offset}
                      x1={x + 10}
                      y1={y + offset}
                      x2={x + node.width - 10}
                      y2={y + offset}
                      stroke="#ca8a04"
                      strokeOpacity={0.14}
                      strokeWidth={1}
                    />
                  ))}

                  {/* Folded bottom-right paper corner */}
                  <path
                    d={foldPath}
                    fill="#eab308"
                    fillOpacity={0.68}
                    stroke={noteStroke}
                    strokeWidth={1}
                    strokeLinejoin="round"
                  />

                  {isEditing ? (
                    <foreignObject x={x} y={y} width={node.width} height={node.height}>
                      <textarea
                        className="inline-note-textarea"
                        autoFocus
                        value={inlineDraft}
                        onChange={(e) => setInlineDraft(e.target.value)}
                        onBlur={() => onCommitEdit(node.id, inlineDraft)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            onCommitEdit(node.id, inlineDraft);
                          } else if (e.key === 'Escape') {
                            onCancelEdit();
                          }
                        }}
                      />
                    </foreignObject>
                  ) : (
                    <text
                      x={x + 11}
                      y={y + 33}
                      fill="#422006"
                      fontSize={12}
                      fontWeight={500}
                    >
                      {lines.map((line, i) => (
                        <tspan key={i} x={x + 11} dy={i === 0 ? 0 : 18}>
                          {line}
                        </tspan>
                      ))}
                    </text>
                  )}

                  {isSelected && !isEditing && (
                    <g
                      transform={`translate(${x + node.width}, ${y + node.height})`}
                      style={{ cursor: 'nwse-resize' }}
                      onPointerDown={(e) => handleResizePointerDown(e, node)}
                      onDoubleClick={(e) => e.stopPropagation()}
                    >
                      <rect x={-10} y={-10} width={20} height={20} fill="transparent" />
                      <rect
                        x={-5}
                        y={-5}
                        width={10}
                        height={10}
                        rx={2.5}
                        fill="#ffffff"
                        stroke="#4f46e5"
                        strokeWidth={2}
                      />
                    </g>
                  )}
                </g>
              );
            }

            const fill = isRoot ? node.color : theme.nodeBg;
            const textColor = isRoot ? theme.rootText : theme.nodeText;
            const strokeColor = isDropTarget
              ? '#10b981'
              : isSelected
                ? '#4f46e5'
                : node.color;
            const strokeWidth = isDropTarget ? 3 : isSelected ? 2.5 : 1.6;
            const hasChildren = scene.edges.some((e) => e.fromId === node.id) || node.hiddenChildCount > 0;
            const ideaMaxChars = Math.max(10, Math.floor((node.width - (isRoot ? 26 : 36)) / 7.5));
            const ideaMaxLines = Math.max(1, Math.floor((node.height - 12) / 18));
            const ideaLines = wrapText(node.text, ideaMaxChars, ideaMaxLines);
            const ideaTextStartY = node.y - ((ideaLines.length - 1) * 18) / 2 + 4.5;

            return (
              <g
                key={node.id}
                data-node-id={node.id}
                style={{
                  cursor: isBeingDragged ? 'grabbing' : 'grab',
                  opacity: isBeingDragged && hoverTarget ? 0.72 : 1,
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
                  rx={theme.borderRadius}
                  fill={fill}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                />

                {!isRoot && (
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
                    x={isRoot ? node.x : x + 18}
                    y={ideaTextStartY}
                    textAnchor={isRoot ? 'middle' : 'start'}
                    fill={textColor}
                    fontSize={isRoot ? 14.5 : 13}
                    fontWeight={isRoot ? 700 : 600}
                  >
                    {ideaLines.map((line, i) => (
                      <tspan key={i} x={isRoot ? node.x : x + 18} dy={i === 0 ? 0 : 18}>
                        {line}
                      </tspan>
                    ))}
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

                {isSelected && !isEditing && (
                  <g
                    transform={`translate(${x + node.width}, ${y + node.height})`}
                    style={{ cursor: 'nwse-resize' }}
                    onPointerDown={(e) => handleResizePointerDown(e, node)}
                    onDoubleClick={(e) => e.stopPropagation()}
                  >
                    <rect x={-10} y={-10} width={20} height={20} fill="transparent" />
                    <rect
                      x={-5}
                      y={-5}
                      width={10}
                      height={10}
                      rx={2.5}
                      fill="#ffffff"
                      stroke="#4f46e5"
                      strokeWidth={2}
                    />
                  </g>
                )}
              </g>
            );
          })}

          {/* Drop target badge when dragging onto another node */}
          {hoverTarget && (
            <g pointerEvents="none">
              <rect
                x={hoverTarget.x - 68}
                y={hoverTarget.y - hoverTarget.height / 2 - 30}
                width={136}
                height={22}
                rx={11}
                fill={hoverTarget.isComposite ? '#10b981' : '#ef4444'}
              />
              <text
                x={hoverTarget.x}
                y={hoverTarget.y - hoverTarget.height / 2 - 15}
                textAnchor="middle"
                fill="#ffffff"
                fontSize={11}
                fontWeight={600}
              >
                {hoverTarget.isComposite ? 'Drop to attach here' : 'Notes cannot have children'}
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
        {hasCustomPositions && (
          <button
            className="btn"
            onClick={onResetPositions}
            title="Reset manually dragged node positions back to automatic layout"
          >
            Auto-Align
          </button>
        )}
      </div>

      {contextMenu && (
        <div
          ref={contextMenuRef}
          className="canvas-context-menu"
          style={{ left: contextMenu.clientX, top: contextMenu.clientY }}
        >
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              const { worldX, worldY } = contextMenu;
              setContextMenu(null);
              onCreateIdeaAt(worldX, worldY);
            }}
          >
            <span
              className="context-menu-swatch"
              style={{ background: '#4f46e5', borderRadius: 5 }}
            />
            <span>New Idea here</span>
          </button>
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              const { worldX, worldY } = contextMenu;
              setContextMenu(null);
              onCreateNoteAt(worldX, worldY);
            }}
          >
            <span
              className="context-menu-swatch"
              style={{ background: '#fef08a', border: '1.5px solid #eab308' }}
            />
            <span>New Sticky Note here</span>
          </button>
        </div>
      )}

      <div className="canvas-hint">
        Double-click space: sticky note · Right-click space: add idea/note · Drag corner handle to resize · Drag to move · ⌘/Ctrl+Z: undo
      </div>
    </div>
  );
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [''];
  }
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxCharsPerLine) {
      current = next;
    } else {
      if (current) {
        lines.push(current);
      }
      current = word.length > maxCharsPerLine ? `${word.slice(0, maxCharsPerLine - 1)}…` : word;
    }
    if (lines.length === maxLines) {
      break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.endsWith('…') ? last : `${last.slice(0, maxCharsPerLine - 1)}…`;
  }

  return lines;
}
