import { UniqueIdGenerator } from '../../domain/IdGenerator';
import type { NodeId, NodeMetadata } from '../../domain/types';
import type { CloneOptions } from '../prototype/Prototype';
import { MindMapComponent } from './MindMapComponent';

/**
 * COMPOSITE PATTERN (Leaf)
 *
 * Represents a terminal note/annotation attached to an idea node.
 * Leaf nodes participate uniformly in traversal, layout, cloning, and moving,
 * while structurally disallowing child nodes.
 */
export class NoteLeaf extends MindMapComponent {
  readonly kind = 'note' as const;

  constructor(id: NodeId, text: string, metadata?: Partial<NodeMetadata>) {
    super(id, text, metadata);
  }

  isComposite(): boolean {
    return false;
  }

  getChildren(): readonly MindMapComponent[] {
    return [];
  }

  /**
   * PROTOTYPE PATTERN (Concrete Implementation)
   */
  clone(options?: CloneOptions): NoteLeaf {
    const idGen = options?.idGenerator ?? new UniqueIdGenerator();
    const label = options?.labelSuffix ? `${this.text}${options.labelSuffix}` : this.text;
    return new NoteLeaf(idGen.nextId('note'), label, {
      ...this.metadata,
      createdAt: new Date().toISOString(),
    });
  }
}
