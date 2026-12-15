import { UniqueIdGenerator } from '../../domain/IdGenerator';
import type { NodeId, NodeMetadata } from '../../domain/types';
import type { CloneOptions } from '../prototype/Prototype';
import { MindMapComponent } from './MindMapComponent';

/**
 * COMPOSITE PATTERN (Composite)
 *
 * Represents a branchable idea node that can own ordered child components
 * (other `IdeaNode`s or terminal `NoteLeaf`s).
 */
export class IdeaNode extends MindMapComponent {
  readonly kind = 'idea' as const;
  private children: MindMapComponent[] = [];

  constructor(id: NodeId, text: string, metadata?: Partial<NodeMetadata>) {
    super(id, text, metadata);
  }

  isComposite(): boolean {
    return true;
  }

  getChildren(): readonly MindMapComponent[] {
    return this.children;
  }

  addChild(child: MindMapComponent, index?: number): void {
    const existingParent = child.getParent();
    if (existingParent instanceof IdeaNode) {
      existingParent.removeChild(child.id);
    }
    child.setParent(this);
    if (index === undefined || index < 0 || index >= this.children.length) {
      this.children.push(child);
    } else {
      this.children.splice(index, 0, child);
    }
  }

  removeChild(childId: NodeId): { removed: MindMapComponent; index: number } | null {
    const index = this.children.findIndex((c) => c.id === childId);
    if (index === -1) {
      return null;
    }
    const [removed] = this.children.splice(index, 1);
    removed.setParent(null);
    return { removed, index };
  }

  getChildIndex(childId: NodeId): number {
    return this.children.findIndex((c) => c.id === childId);
  }

  moveChildToIndex(childId: NodeId, targetIndex: number): boolean {
    const currentIndex = this.getChildIndex(childId);
    if (currentIndex === -1) {
      return false;
    }
    const clamped = Math.max(0, Math.min(targetIndex, this.children.length - 1));
    if (currentIndex === clamped) {
      return false;
    }
    const [child] = this.children.splice(currentIndex, 1);
    this.children.splice(clamped, 0, child);
    return true;
  }

  /**
   * PROTOTYPE PATTERN (Concrete Implementation)
   *
   * Recursively clones this node and its entire subtree with freshly minted IDs.
   */
  clone(options?: CloneOptions): IdeaNode {
    const idGen = options?.idGenerator ?? new UniqueIdGenerator();
    const label = options?.labelSuffix ? `${this.text}${options.labelSuffix}` : this.text;
    const copy = new IdeaNode(idGen.nextId('idea'), label, {
      ...this.metadata,
      createdAt: new Date().toISOString(),
    });
    for (const child of this.children) {
      copy.addChild(child.clone({ idGenerator: idGen }));
    }
    return copy;
  }
}
