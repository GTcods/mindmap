import { UniqueIdGenerator, type IdGenerator } from '../../domain/IdGenerator';
import { MindMapDocument } from '../../domain/MindMapDocument';
import type { NodeMetadata } from '../../domain/types';
import { IdeaNode } from '../composite/IdeaNode';
import type { MindMapComponent } from '../composite/MindMapComponent';
import { NodeFactoryRegistry } from '../factory/NodeFactory';

/**
 * BUILDER PATTERN
 *
 * Provides a fluent, stateful API for assembling nested MindMapDocument trees
 * step by step (maintaining a parent cursor stack) without manual parent/child
 * wiring boilerplate.
 */
export class MindMapBuilder {
  private readonly idGenerator: IdGenerator;
  private readonly factory: NodeFactoryRegistry;
  private docId?: string;
  private title = 'Untitled Mind Map';
  private rootNode: IdeaNode | null = null;
  private cursorStack: IdeaNode[] = [];
  private lastAdded: MindMapComponent | null = null;

  constructor(idGenerator: IdGenerator = new UniqueIdGenerator()) {
    this.idGenerator = idGenerator;
    this.factory = new NodeFactoryRegistry(idGenerator);
  }

  withId(id: string): this {
    this.docId = id;
    return this;
  }

  withTitle(title: string): this {
    this.title = title;
    return this;
  }

  root(text: string, metadata?: Partial<NodeMetadata>): this {
    const created = this.factory.create('idea', {
      text,
      depth: 0,
      metadata,
    }) as IdeaNode;
    this.rootNode = created;
    this.cursorStack = [created];
    this.lastAdded = created;
    return this;
  }

  addIdea(text: string, metadata?: Partial<NodeMetadata>): this {
    const parent = this.requireCurrentParent();
    const created = this.factory.create('idea', {
      text,
      depth: parent.getDepth() + 1,
      metadata,
    }) as IdeaNode;
    parent.addChild(created);
    this.lastAdded = created;
    return this;
  }

  addNote(text: string, metadata?: Partial<NodeMetadata>): this {
    const parent = this.requireCurrentParent();
    const created = this.factory.create('note', {
      text,
      depth: parent.getDepth() + 1,
      metadata,
    });
    parent.addChild(created);
    this.lastAdded = created;
    return this;
  }

  /**
   * Descends into the most recently added IdeaNode so subsequent calls attach
   * children beneath it.
   */
  enter(): this {
    if (!(this.lastAdded instanceof IdeaNode)) {
      throw new Error('Cannot enter(): the last added node is not a composite IdeaNode.');
    }
    this.cursorStack.push(this.lastAdded);
    return this;
  }

  /**
   * Moves the builder cursor one level up toward the root.
   */
  up(): this {
    if (this.cursorStack.length > 1) {
      this.cursorStack.pop();
    }
    this.lastAdded = this.cursorStack[this.cursorStack.length - 1] ?? null;
    return this;
  }

  toRoot(): this {
    if (this.rootNode) {
      this.cursorStack = [this.rootNode];
      this.lastAdded = this.rootNode;
    }
    return this;
  }

  build(): MindMapDocument {
    if (!this.rootNode) {
      throw new Error('Cannot build MindMapDocument before calling root().');
    }
    const id = this.docId ?? this.idGenerator.nextId('doc');
    return new MindMapDocument(id, this.title, this.rootNode);
  }

  private requireCurrentParent(): IdeaNode {
    const current = this.cursorStack[this.cursorStack.length - 1];
    if (!current) {
      throw new Error('Call root() before adding child nodes.');
    }
    return current;
  }
}
