import type { LayoutKind, NodeId, StyleKind } from '../../domain/types';
import type { MindMapComponent } from '../composite/MindMapComponent';
import { createRenderStyle, type EdgeOrientation, type RenderStyle } from './RenderStyle';
import type { Bounds, Point, PositionedNode, RenderedEdge, SceneGraph } from './SceneGraph';

const DEFAULT_FALLBACK_COLOR = '#4f46e5';

export interface LiveDragOffset {
  nodeId: NodeId;
  dx: number;
  dy: number;
}

export interface LiveResizeState {
  nodeId: NodeId;
  width: number;
  height: number;
}

/**
 * BRIDGE PATTERN (Abstraction)
 *
 * Computes positioned nodes and delegates connector geometry + styling tokens
 * to the injected `RenderStyle` implementor. Layouts and visual styles vary
 * completely independently (3 layouts × 3 styles = 9 combinations).
 */
export abstract class MindMapLayout {
  readonly kind: LayoutKind;
  protected style: RenderStyle;
  private activeResize: LiveResizeState | null = null;

  constructor(kind: LayoutKind, style: RenderStyle) {
    this.kind = kind;
    this.style = style;
  }

  setStyle(style: RenderStyle): void {
    this.style = style;
  }

  render(
    root: MindMapComponent,
    liveDrag?: LiveDragOffset | null,
    liveResize?: LiveResizeState | null,
  ): SceneGraph {
    this.activeResize = liveResize ?? null;
    try {
      const nodes = this.computePositions(root);
      this.applySubtreeOffsets(root, nodes, liveDrag ?? null);

      // Lay out each standalone floating tree or sticky note independently at its canvas coordinates
      for (const child of root.getChildren()) {
        if (!child.metadata.floating) {
          continue;
        }
        const subNodes = this.computePositions(child);
        const subRoot = subNodes.find((n) => n.id === child.id);
        if (subRoot) {
          const anchorX = child.metadata.offsetX ?? 0;
          const anchorY = child.metadata.offsetY ?? 0;
          const shiftX = anchorX - subRoot.x;
          const shiftY = anchorY - subRoot.y;
          for (const subNode of subNodes) {
            subNode.x = Math.round(subNode.x + shiftX);
            subNode.y = Math.round(subNode.y + shiftY);
          }
          this.applySubtreeOffsets(child, subNodes, liveDrag ?? null, true);
          subRoot.parentId = null;
          subRoot.floating = true;
        }
        nodes.push(...subNodes);
      }

      const byId = new Map<string, PositionedNode>(nodes.map((n) => [n.id, n]));
      const orientation = this.getOrientation();

      const edges: RenderedEdge[] = [];
      for (const child of nodes) {
        if (!child.parentId || child.floating) {
          continue;
        }
        const parent = byId.get(child.parentId);
        if (!parent) {
          continue;
        }
        const { from, to } = this.getAnchorPoints(parent, child);
        edges.push({
          id: `${parent.id}->${child.id}`,
          fromId: parent.id,
          toId: child.id,
          path: this.style.buildEdgePath(from, to, orientation),
          color: child.color,
          strokeWidth: this.style.getEdgeWidth(child.depth),
          dashed: child.kind === 'note',
        });
      }

      return {
        nodes,
        edges,
        bounds: this.computeBounds(nodes),
        theme: this.style.getTheme(),
      };
    } finally {
      this.activeResize = null;
    }
  }

  private applySubtreeOffsets(
    root: MindMapComponent,
    nodes: PositionedNode[],
    liveDrag: LiveDragOffset | null,
    skipRootOwnOffset = false,
  ): void {
    const cumulative = new Map<NodeId, Point>();

    const walk = (node: MindMapComponent, parentDx: number, parentDy: number, isRoot: boolean): void => {
      const ownDx = isRoot && skipRootOwnOffset ? 0 : (node.metadata.offsetX ?? 0);
      const ownDy = isRoot && skipRootOwnOffset ? 0 : (node.metadata.offsetY ?? 0);
      const dragDx = liveDrag && liveDrag.nodeId === node.id ? liveDrag.dx : 0;
      const dragDy = liveDrag && liveDrag.nodeId === node.id ? liveDrag.dy : 0;
      const totalDx = parentDx + ownDx + dragDx;
      const totalDy = parentDy + ownDy + dragDy;
      cumulative.set(node.id, { x: totalDx, y: totalDy });

      for (const child of this.getVisibleChildren(node)) {
        walk(child, totalDx, totalDy, false);
      }
    };

    walk(root, 0, 0, true);

    for (const positioned of nodes) {
      const delta = cumulative.get(positioned.id);
      if (delta && (delta.x !== 0 || delta.y !== 0)) {
        positioned.x = Math.round(positioned.x + delta.x);
        positioned.y = Math.round(positioned.y + delta.y);
      }
    }
  }

  protected abstract getOrientation(): EdgeOrientation;

  protected abstract computePositions(root: MindMapComponent): PositionedNode[];

  protected abstract getAnchorPoints(
    parent: PositionedNode,
    child: PositionedNode,
  ): { from: Point; to: Point };

  protected measureNode(node: MindMapComponent, depth: number): { width: number; height: number } {
    if (this.activeResize && this.activeResize.nodeId === node.id) {
      return {
        width: Math.round(this.activeResize.width),
        height: Math.round(this.activeResize.height),
      };
    }

    if (node.kind === 'note') {
      return {
        width: node.metadata.width ?? 138,
        height: node.metadata.height ?? 112,
      };
    }

    const extra = depth === 0 ? 58 : 48;
    const autoWidth = Math.min(248, Math.max(118, Math.round(node.text.length * 7.8 + extra)));
    const autoHeight = depth === 0 ? 48 : 40;
    return {
      width: node.metadata.width ?? autoWidth,
      height: node.metadata.height ?? autoHeight,
    };
  }

  protected getVisibleChildren(node: MindMapComponent): readonly MindMapComponent[] {
    if (node.metadata.collapsed) {
      return [];
    }
    return node.getChildren().filter((child) => !child.metadata.floating);
  }

  protected makePositionedNode(
    node: MindMapComponent,
    depth: number,
    x: number,
    y: number,
    width: number,
    height: number,
  ): PositionedNode {
    const hiddenChildCount = node.metadata.collapsed ? node.getSubtreeSize() - 1 : 0;
    return {
      id: node.id,
      parentId: node.getParent()?.id ?? null,
      kind: node.kind,
      text: node.text,
      depth,
      x: Math.round(x),
      y: Math.round(y),
      width,
      height,
      color: node.metadata.color ?? DEFAULT_FALLBACK_COLOR,
      collapsed: Boolean(node.metadata.collapsed),
      hiddenChildCount,
      isComposite: node.isComposite(),
      floating: Boolean(node.metadata.floating),
    };
  }

  private computeBounds(nodes: PositionedNode[]): Bounds {
    if (nodes.length === 0) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const node of nodes) {
      minX = Math.min(minX, node.x - node.width / 2);
      maxX = Math.max(maxX, node.x + node.width / 2);
      minY = Math.min(minY, node.y - node.height / 2);
      maxY = Math.max(maxY, node.y + node.height / 2);
    }
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    };
  }
}

/**
 * BRIDGE PATTERN (Refined Abstraction 1 — Horizontal Left-to-Right Tree)
 */
export class HorizontalTreeLayout extends MindMapLayout {
  private readonly xGap = 76;
  private readonly yGap = 20;

  constructor(style: RenderStyle) {
    super('horizontal', style);
  }

  protected getOrientation(): EdgeOrientation {
    return 'horizontal';
  }

  protected getAnchorPoints(
    parent: PositionedNode,
    child: PositionedNode,
  ): { from: Point; to: Point } {
    if (child.x >= parent.x) {
      return {
        from: { x: parent.x + parent.width / 2, y: parent.y },
        to: { x: child.x - child.width / 2, y: child.y },
      };
    }
    return {
      from: { x: parent.x - parent.width / 2, y: parent.y },
      to: { x: child.x + child.width / 2, y: child.y },
    };
  }

  protected computePositions(root: MindMapComponent): PositionedNode[] {
    const heightMemo = new Map<string, number>();

    const measureSubtreeHeight = (node: MindMapComponent, depth: number): number => {
      const { height } = this.measureNode(node, depth);
      const children = this.getVisibleChildren(node);
      if (children.length === 0) {
        heightMemo.set(node.id, height);
        return height;
      }
      let sum = 0;
      for (const child of children) {
        sum += measureSubtreeHeight(child, depth + 1);
      }
      sum += this.yGap * (children.length - 1);
      const total = Math.max(height, sum);
      heightMemo.set(node.id, total);
      return total;
    };

    const totalHeight = measureSubtreeHeight(root, 0);
    const result: PositionedNode[] = [];

    const place = (
      node: MindMapComponent,
      depth: number,
      leftEdgeX: number,
      topY: number,
    ): void => {
      const { width, height } = this.measureNode(node, depth);
      const subtreeHeight = heightMemo.get(node.id) ?? height;
      const centerX = leftEdgeX + width / 2;
      const centerY = topY + subtreeHeight / 2;

      result.push(this.makePositionedNode(node, depth, centerX, centerY, width, height));

      const children = this.getVisibleChildren(node);
      if (children.length === 0) {
        return;
      }

      const childrenTotalHeight =
        children.reduce((acc, c) => acc + (heightMemo.get(c.id) ?? 40), 0) +
        this.yGap * (children.length - 1);

      let cursorY = topY + (subtreeHeight - childrenTotalHeight) / 2;
      const nextLeftX = leftEdgeX + width + this.xGap;

      for (const child of children) {
        const childSpan = heightMemo.get(child.id) ?? 40;
        place(child, depth + 1, nextLeftX, cursorY);
        cursorY += childSpan + this.yGap;
      }
    };

    place(root, 0, 0, -totalHeight / 2);
    return result;
  }
}

/**
 * BRIDGE PATTERN (Refined Abstraction 2 — Vertical Top-Down Tree)
 */
export class VerticalTreeLayout extends MindMapLayout {
  private readonly xGap = 28;
  private readonly yGap = 72;

  constructor(style: RenderStyle) {
    super('vertical', style);
  }

  protected getOrientation(): EdgeOrientation {
    return 'vertical';
  }

  protected getAnchorPoints(
    parent: PositionedNode,
    child: PositionedNode,
  ): { from: Point; to: Point } {
    if (child.y >= parent.y) {
      return {
        from: { x: parent.x, y: parent.y + parent.height / 2 },
        to: { x: child.x, y: child.y - child.height / 2 },
      };
    }
    return {
      from: { x: parent.x, y: parent.y - parent.height / 2 },
      to: { x: child.x, y: child.y + child.height / 2 },
    };
  }

  protected computePositions(root: MindMapComponent): PositionedNode[] {
    const widthMemo = new Map<string, number>();

    const measureSubtreeWidth = (node: MindMapComponent, depth: number): number => {
      const { width } = this.measureNode(node, depth);
      const children = this.getVisibleChildren(node);
      if (children.length === 0) {
        widthMemo.set(node.id, width);
        return width;
      }
      let sum = 0;
      for (const child of children) {
        sum += measureSubtreeWidth(child, depth + 1);
      }
      sum += this.xGap * (children.length - 1);
      const total = Math.max(width, sum);
      widthMemo.set(node.id, total);
      return total;
    };

    const totalWidth = measureSubtreeWidth(root, 0);
    const result: PositionedNode[] = [];

    const place = (
      node: MindMapComponent,
      depth: number,
      leftX: number,
      topEdgeY: number,
    ): void => {
      const { width, height } = this.measureNode(node, depth);
      const subtreeWidth = widthMemo.get(node.id) ?? width;
      const centerX = leftX + subtreeWidth / 2;
      const centerY = topEdgeY + height / 2;

      result.push(this.makePositionedNode(node, depth, centerX, centerY, width, height));

      const children = this.getVisibleChildren(node);
      if (children.length === 0) {
        return;
      }

      const childrenTotalWidth =
        children.reduce((acc, c) => acc + (widthMemo.get(c.id) ?? 120), 0) +
        this.xGap * (children.length - 1);

      let cursorX = leftX + (subtreeWidth - childrenTotalWidth) / 2;
      const nextTopY = topEdgeY + height + this.yGap;

      for (const child of children) {
        const childSpan = widthMemo.get(child.id) ?? 120;
        place(child, depth + 1, cursorX, nextTopY);
        cursorX += childSpan + this.xGap;
      }
    };

    place(root, 0, -totalWidth / 2, 0);
    return result;
  }
}

/**
 * BRIDGE PATTERN (Refined Abstraction 3 — Radial Mind Map)
 */
export class RadialTreeLayout extends MindMapLayout {
  private readonly ringSpacing = 225;

  constructor(style: RenderStyle) {
    super('radial', style);
  }

  protected getOrientation(): EdgeOrientation {
    return 'radial';
  }

  protected getAnchorPoints(
    parent: PositionedNode,
    child: PositionedNode,
  ): { from: Point; to: Point } {
    return {
      from: { x: parent.x, y: parent.y },
      to: { x: child.x, y: child.y },
    };
  }

  protected computePositions(root: MindMapComponent): PositionedNode[] {
    const leafWeightMemo = new Map<string, number>();

    const measureWeight = (node: MindMapComponent): number => {
      const children = this.getVisibleChildren(node);
      if (children.length === 0) {
        leafWeightMemo.set(node.id, 1);
        return 1;
      }
      let sum = 0;
      for (const child of children) {
        sum += measureWeight(child);
      }
      leafWeightMemo.set(node.id, sum);
      return sum;
    };

    const totalWeight = measureWeight(root);
    const result: PositionedNode[] = [];
    const rootSize = this.measureNode(root, 0);
    result.push(this.makePositionedNode(root, 0, 0, 0, rootSize.width, rootSize.height));

    const placeChildren = (
      parent: MindMapComponent,
      depth: number,
      startAngle: number,
      endAngle: number,
    ): void => {
      const children = this.getVisibleChildren(parent);
      if (children.length === 0) {
        return;
      }
      const parentWeight = leafWeightMemo.get(parent.id) ?? children.length;
      const radius = depth * this.ringSpacing;
      let cursorAngle = startAngle;

      for (const child of children) {
        const childWeight = leafWeightMemo.get(child.id) ?? 1;
        const share = (endAngle - startAngle) * (childWeight / Math.max(1, parentWeight));
        const midAngle = cursorAngle + share / 2;
        const { width, height } = this.measureNode(child, depth);
        const x = Math.cos(midAngle) * radius;
        const y = Math.sin(midAngle) * radius;

        result.push(this.makePositionedNode(child, depth, x, y, width, height));
        placeChildren(child, depth + 1, cursorAngle, cursorAngle + share);
        cursorAngle += share;
      }
    };

    const initialWeight = Math.max(1, totalWeight);
    void initialWeight;
    placeChildren(root, 1, -Math.PI / 2, Math.PI * 1.5);
    return result;
  }
}

export function createLayoutEngine(layout: LayoutKind, styleKind: StyleKind): MindMapLayout {
  const style = createRenderStyle(styleKind);
  switch (layout) {
    case 'vertical':
      return new VerticalTreeLayout(style);
    case 'radial':
      return new RadialTreeLayout(style);
    case 'horizontal':
    default:
      return new HorizontalTreeLayout(style);
  }
}
