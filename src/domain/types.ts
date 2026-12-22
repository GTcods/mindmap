export type NodeId = string;

export type NodeKind = 'idea' | 'note';

export interface NodeMetadata {
  color?: string;
  icon?: string;
  createdAt: string;
  collapsed?: boolean;
  offsetX?: number;
  offsetY?: number;
  width?: number;
  height?: number;
  floating?: boolean;
}

export interface SerializedNode {
  id: NodeId;
  kind: NodeKind;
  text: string;
  metadata: NodeMetadata;
  children?: SerializedNode[];
}

export interface SerializedDocument {
  id: string;
  title: string;
  root: SerializedNode;
}

export type LayoutKind = 'horizontal' | 'vertical' | 'radial';

export type StyleKind = 'organic' | 'blueprint' | 'midnight';

export interface DocumentStats {
  totalNodes: number;
  ideaCount: number;
  noteCount: number;
  maxDepth: number;
}
