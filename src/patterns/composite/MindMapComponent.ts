import type { NodeId, NodeKind, NodeMetadata, SerializedNode } from '../../domain/types';
import type { CloneOptions, Prototype } from '../prototype/Prototype';

/**
 * COMPOSITE PATTERN (Component Base)
 *
 * Defines the uniform interface for both composite branch nodes (`IdeaNode`)
 * and terminal leaf annotations (`NoteLeaf`). Traversal, search, metrics,
 * serialization, and deep cloning work identically across the whole tree.
 */
export abstract class MindMapComponent implements Prototype<MindMapComponent> {
  readonly id: NodeId;
  abstract readonly kind: NodeKind;
  text: string;
  metadata: NodeMetadata;
  private parent: MindMapComponent | null = null;

  constructor(id: NodeId, text: string, metadata?: Partial<NodeMetadata>) {
    this.id = id;
    this.text = text;
    this.metadata = {
      color: metadata?.color,
      icon: metadata?.icon,
      createdAt: metadata?.createdAt ?? new Date().toISOString(),
      collapsed: metadata?.collapsed ?? false,
    };
  }

  getParent(): MindMapComponent | null {
    return this.parent;
  }

  setParent(parent: MindMapComponent | null): void {
    this.parent = parent;
  }

  isRoot(): boolean {
    return this.parent === null;
  }

  abstract isComposite(): boolean;

  abstract getChildren(): readonly MindMapComponent[];

  abstract clone(options?: CloneOptions): MindMapComponent;

  getDepth(): number {
    let depth = 0;
    let current = this.parent;
    while (current !== null) {
      depth += 1;
      current = current.getParent();
    }
    return depth;
  }

  getSubtreeSize(): number {
    let total = 1;
    for (const child of this.getChildren()) {
      total += child.getSubtreeSize();
    }
    return total;
  }

  findById(targetId: NodeId): MindMapComponent | null {
    if (this.id === targetId) {
      return this;
    }
    for (const child of this.getChildren()) {
      const match = child.findById(targetId);
      if (match) {
        return match;
      }
    }
    return null;
  }

  isAncestorOf(targetId: NodeId): boolean {
    for (const child of this.getChildren()) {
      if (child.id === targetId || child.isAncestorOf(targetId)) {
        return true;
      }
    }
    return false;
  }

  collectSubtreeIds(): NodeId[] {
    const ids: NodeId[] = [this.id];
    for (const child of this.getChildren()) {
      ids.push(...child.collectSubtreeIds());
    }
    return ids;
  }

  traverse(visitor: (node: MindMapComponent, depth: number) => void, depth = 0): void {
    visitor(this, depth);
    for (const child of this.getChildren()) {
      child.traverse(visitor, depth + 1);
    }
  }

  toSerialized(): SerializedNode {
    const base: SerializedNode = {
      id: this.id,
      kind: this.kind,
      text: this.text,
      metadata: { ...this.metadata },
    };
    const children = this.getChildren();
    if (children.length > 0) {
      base.children = children.map((child) => child.toSerialized());
    }
    return base;
  }
}
