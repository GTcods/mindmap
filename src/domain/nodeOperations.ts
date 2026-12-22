import { UniqueIdGenerator, type IdGenerator } from './IdGenerator';
import type { NodeId, NodeKind, NodeMetadata } from './types';
import { IdeaNode } from '../patterns/composite/IdeaNode';
import type { MindMapComponent } from '../patterns/composite/MindMapComponent';
import { NoteLeaf } from '../patterns/composite/NoteLeaf';

const BRANCH_PALETTE = [
  '#4f46e5', // indigo (root)
  '#0ea5e9', // sky
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ec4899', // pink
  '#8b5cf6', // violet
];

export interface CreateNodeInput {
  id?: NodeId;
  text: string;
  depth?: number;
  metadata?: Partial<NodeMetadata>;
}

/**
 * Plain factory helper replacing an over-engineered Factory Method hierarchy.
 */
export function createNode(
  kind: NodeKind,
  input: CreateNodeInput,
  idGenerator: IdGenerator = new UniqueIdGenerator(),
): MindMapComponent {
  const id = input.id ?? idGenerator.nextId(kind);
  const text = input.text.trim();
  const depth = input.depth ?? 0;

  if (kind === 'note') {
    return new NoteLeaf(id, text, {
      color: '#64748b',
      icon: 'note',
      ...input.metadata,
      createdAt: input.metadata?.createdAt ?? new Date().toISOString(),
    });
  }

  return new IdeaNode(id, text, {
    color: BRANCH_PALETTE[depth % BRANCH_PALETTE.length],
    collapsed: false,
    ...input.metadata,
    createdAt: input.metadata?.createdAt ?? new Date().toISOString(),
  });
}

/**
 * Deep-clones a node and its entire descendant subtree with freshly minted IDs.
 */
export function cloneSubtree(
  node: MindMapComponent,
  idGenerator: IdGenerator = new UniqueIdGenerator(),
  labelSuffix?: string,
): MindMapComponent {
  const label = labelSuffix ? `${node.text}${labelSuffix}` : node.text;
  const cloned = createNode(
    node.kind,
    {
      text: label,
      depth: node.getDepth(),
      metadata: {
        ...node.metadata,
        createdAt: new Date().toISOString(),
      },
    },
    idGenerator,
  );

  if (cloned instanceof IdeaNode) {
    for (const child of node.getChildren()) {
      cloned.addChild(cloneSubtree(child, idGenerator));
    }
  }

  return cloned;
}
