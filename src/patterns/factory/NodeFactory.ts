import { UniqueIdGenerator, type IdGenerator } from '../../domain/IdGenerator';
import type { NodeId, NodeKind, NodeMetadata } from '../../domain/types';
import { IdeaNode } from '../composite/IdeaNode';
import type { MindMapComponent } from '../composite/MindMapComponent';
import { NoteLeaf } from '../composite/NoteLeaf';

export interface NodeCreationInput {
  id?: NodeId;
  text: string;
  depth?: number;
  metadata?: Partial<NodeMetadata>;
}

const BRANCH_PALETTE = [
  '#4f46e5', // indigo (root)
  '#0ea5e9', // sky
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ec4899', // pink
  '#8b5cf6', // violet
];

/**
 * FACTORY METHOD PATTERN (Abstract Creator)
 *
 * Encapsulates common node initialization (ID minting, timestamping, default
 * color selection) while delegating concrete node instantiation to subclasses.
 */
export abstract class NodeCreator {
  protected readonly idGenerator: IdGenerator;

  constructor(idGenerator: IdGenerator = new UniqueIdGenerator()) {
    this.idGenerator = idGenerator;
  }

  create(input: NodeCreationInput): MindMapComponent {
    const id = input.id ?? this.idGenerator.nextId(this.getIdPrefix());
    const normalizedText = input.text.trim();
    const metadata: Partial<NodeMetadata> = {
      ...this.getDefaultMetadata(input.depth ?? 0),
      ...input.metadata,
      createdAt: input.metadata?.createdAt ?? new Date().toISOString(),
    };
    return this.instantiateNode(id, normalizedText, metadata);
  }

  protected abstract getIdPrefix(): string;

  protected abstract getDefaultMetadata(depth: number): Partial<NodeMetadata>;

  protected abstract instantiateNode(
    id: NodeId,
    text: string,
    metadata: Partial<NodeMetadata>,
  ): MindMapComponent;
}

/**
 * FACTORY METHOD PATTERN (Concrete Creator — Composite IdeaNode)
 */
export class IdeaNodeCreator extends NodeCreator {
  protected getIdPrefix(): string {
    return 'idea';
  }

  protected getDefaultMetadata(depth: number): Partial<NodeMetadata> {
    const color = BRANCH_PALETTE[depth % BRANCH_PALETTE.length];
    return { color, collapsed: false };
  }

  protected instantiateNode(
    id: NodeId,
    text: string,
    metadata: Partial<NodeMetadata>,
  ): IdeaNode {
    return new IdeaNode(id, text, metadata);
  }
}

/**
 * FACTORY METHOD PATTERN (Concrete Creator — Leaf NoteLeaf)
 */
export class NoteLeafCreator extends NodeCreator {
  protected getIdPrefix(): string {
    return 'note';
  }

  protected getDefaultMetadata(): Partial<NodeMetadata> {
    return { color: '#64748b', icon: 'note' };
  }

  protected instantiateNode(
    id: NodeId,
    text: string,
    metadata: Partial<NodeMetadata>,
  ): NoteLeaf {
    return new NoteLeaf(id, text, metadata);
  }
}

/**
 * Registry mapping `NodeKind` to its corresponding `NodeCreator`.
 */
export class NodeFactoryRegistry {
  private readonly creators: Record<NodeKind, NodeCreator>;

  constructor(idGenerator: IdGenerator = new UniqueIdGenerator()) {
    this.creators = {
      idea: new IdeaNodeCreator(idGenerator),
      note: new NoteLeafCreator(idGenerator),
    };
  }

  getCreator(kind: NodeKind): NodeCreator {
    return this.creators[kind];
  }

  create(kind: NodeKind, input: NodeCreationInput): MindMapComponent {
    return this.creators[kind].create(input);
  }
}
