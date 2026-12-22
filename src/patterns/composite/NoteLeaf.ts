import type { NodeId, NodeMetadata } from '../../domain/types';
import { MindMapComponent } from './MindMapComponent';

/**
 * COMPOSITE PATTERN (Leaf)
 *
 * Represents a terminal note/annotation attached to an idea node.
 * Leaf nodes participate uniformly in traversal, layout, and moving,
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
}
