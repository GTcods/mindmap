import type { NodeId, NodeKind } from '../../domain/types';

export interface Point {
  x: number;
  y: number;
}

export interface PositionedNode {
  id: NodeId;
  parentId: NodeId | null;
  kind: NodeKind;
  text: string;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  collapsed: boolean;
  hiddenChildCount: number;
  isComposite: boolean;
  floating: boolean;
}

export interface RenderedEdge {
  id: string;
  fromId: NodeId;
  toId: NodeId;
  path: string;
  color: string;
  strokeWidth: number;
  dashed: boolean;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface ThemeTokens {
  id: string;
  name: string;
  canvasBg: string;
  gridColor: string;
  nodeBg: string;
  nodeText: string;
  noteBg: string;
  noteText: string;
  rootText: string;
  borderRadius: number;
  shadow: string;
  edgeOpacity: number;
  isDark: boolean;
}

export interface SceneGraph {
  nodes: PositionedNode[];
  edges: RenderedEdge[];
  bounds: Bounds;
  theme: ThemeTokens;
}
