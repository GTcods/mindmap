import type { IdGenerator } from '../../domain/IdGenerator';
import type { MindMapDocument } from '../../domain/MindMapDocument';
import { cloneSubtree } from '../../domain/nodeOperations';
import type { NodeId } from '../../domain/types';
import { IdeaNode } from '../composite/IdeaNode';
import type { MindMapComponent } from '../composite/MindMapComponent';
import type { MindMapCommand } from './MindMapCommand';

/**
 * COMMAND PATTERN (Concrete Commands)
 *
 * Each command captures the minimal state required to cleanly execute and
 * exactly reverse its mutation on the Composite tree.
 */

export class AddNodeCommand implements MindMapCommand {
  readonly description: string;
  readonly timestamp = new Date().toISOString();
  private readonly document: MindMapDocument;
  private readonly parentId: NodeId;
  private readonly node: MindMapComponent;
  private readonly index?: number;

  constructor(
    document: MindMapDocument,
    parentId: NodeId,
    node: MindMapComponent,
    index?: number,
  ) {
    this.document = document;
    this.parentId = parentId;
    this.node = node;
    this.index = index;
    const label = node.kind === 'note' ? 'note' : 'idea';
    this.description = `Add ${label} "${node.text}"`;
  }

  execute(): void {
    const parent = this.document.findNode(this.parentId);
    if (!(parent instanceof IdeaNode)) {
      throw new Error(`Parent "${this.parentId}" is not a composite IdeaNode.`);
    }
    parent.metadata.collapsed = false;
    parent.addChild(this.node, this.index);
  }

  undo(): void {
    const parent = this.document.findNode(this.parentId);
    if (parent instanceof IdeaNode) {
      parent.removeChild(this.node.id);
    }
  }
}

export class EditNodeCommand implements MindMapCommand {
  readonly description: string;
  readonly timestamp = new Date().toISOString();
  private readonly document: MindMapDocument;
  private readonly nodeId: NodeId;
  private readonly nextText: string;
  private readonly nextColor?: string;
  private prevText = '';
  private prevColor?: string;

  constructor(
    document: MindMapDocument,
    nodeId: NodeId,
    updates: { text?: string; color?: string },
  ) {
    this.document = document;
    this.nodeId = nodeId;
    const node = document.findNode(nodeId);
    this.prevText = node?.text ?? '';
    this.prevColor = node?.metadata.color;
    this.nextText = updates.text !== undefined ? updates.text.trim() : this.prevText;
    this.nextColor = updates.color !== undefined ? updates.color : this.prevColor;
    this.description =
      updates.text !== undefined && this.nextText !== this.prevText
        ? `Rename "${this.prevText}" → "${this.nextText}"`
        : `Style "${this.prevText}"`;
  }

  execute(): void {
    const node = this.document.findNode(this.nodeId);
    if (!node) {
      throw new Error(`Node "${this.nodeId}" not found.`);
    }
    node.text = this.nextText;
    node.metadata.color = this.nextColor;
  }

  undo(): void {
    const node = this.document.findNode(this.nodeId);
    if (node) {
      node.text = this.prevText;
      node.metadata.color = this.prevColor;
    }
  }
}

export class DeleteNodeCommand implements MindMapCommand {
  readonly description: string;
  readonly timestamp = new Date().toISOString();
  private readonly document: MindMapDocument;
  private readonly nodeId: NodeId;
  private removedNode: MindMapComponent | null = null;
  private previousParentId: NodeId | null = null;
  private previousIndex = -1;

  constructor(document: MindMapDocument, nodeId: NodeId) {
    this.document = document;
    this.nodeId = nodeId;
    const target = document.findNode(nodeId);
    this.description = `Delete "${target?.text ?? nodeId}"`;
  }

  execute(): void {
    const target = this.document.findNode(this.nodeId);
    if (!target) {
      throw new Error(`Node "${this.nodeId}" not found.`);
    }
    const parent = target.getParent();
    if (!(parent instanceof IdeaNode)) {
      throw new Error('Cannot delete root node.');
    }
    const removal = parent.removeChild(target.id);
    if (removal) {
      this.removedNode = removal.removed;
      this.previousParentId = parent.id;
      this.previousIndex = removal.index;
    }
  }

  undo(): void {
    if (!this.removedNode || !this.previousParentId) {
      return;
    }
    const parent = this.document.findNode(this.previousParentId);
    if (parent instanceof IdeaNode) {
      parent.addChild(this.removedNode, this.previousIndex);
    }
  }
}

export class MoveNodeCommand implements MindMapCommand {
  readonly description: string;
  readonly timestamp = new Date().toISOString();
  private readonly document: MindMapDocument;
  private readonly nodeId: NodeId;
  private readonly newParentId: NodeId;
  private readonly targetIndex?: number;
  private oldParentId: NodeId | null = null;
  private oldIndex = -1;
  private oldOffsetX?: number;
  private oldOffsetY?: number;
  private oldFloating?: boolean;

  constructor(
    document: MindMapDocument,
    nodeId: NodeId,
    newParentId: NodeId,
    targetIndex?: number,
  ) {
    this.document = document;
    this.nodeId = nodeId;
    this.newParentId = newParentId;
    this.targetIndex = targetIndex;
    const node = document.findNode(nodeId);
    const target = document.findNode(newParentId);
    this.description =
      node?.getParent()?.id === newParentId && !node?.metadata.floating
        ? `Reorder "${node?.text ?? nodeId}"`
        : `Attach "${node?.text ?? nodeId}" → "${target?.text ?? newParentId}"`;
  }

  execute(): void {
    const node = this.document.findNode(this.nodeId);
    const newParent = this.document.findNode(this.newParentId);
    if (!node || !(newParent instanceof IdeaNode)) {
      throw new Error('Invalid move target.');
    }
    const currentParent = node.getParent();
    if (!(currentParent instanceof IdeaNode)) {
      throw new Error('Cannot move root node.');
    }

    this.oldParentId = currentParent.id;
    this.oldIndex = currentParent.getChildIndex(node.id);
    this.oldOffsetX = node.metadata.offsetX;
    this.oldOffsetY = node.metadata.offsetY;
    this.oldFloating = node.metadata.floating;

    if (currentParent.id === newParent.id && this.targetIndex !== undefined && !node.metadata.floating) {
      currentParent.moveChildToIndex(node.id, this.targetIndex);
    } else {
      currentParent.removeChild(node.id);
      newParent.metadata.collapsed = false;
      node.metadata.floating = undefined;
      node.metadata.offsetX = undefined;
      node.metadata.offsetY = undefined;
      newParent.addChild(node, this.targetIndex);
    }
  }

  undo(): void {
    if (!this.oldParentId) {
      return;
    }
    const node = this.document.findNode(this.nodeId);
    const oldParent = this.document.findNode(this.oldParentId);
    if (!node || !(oldParent instanceof IdeaNode)) {
      return;
    }
    const currentParent = node.getParent();
    if (currentParent instanceof IdeaNode && currentParent.id === oldParent.id && !this.oldFloating) {
      oldParent.moveChildToIndex(node.id, this.oldIndex);
    } else if (currentParent instanceof IdeaNode) {
      currentParent.removeChild(node.id);
      node.metadata.floating = this.oldFloating;
      node.metadata.offsetX = this.oldOffsetX;
      node.metadata.offsetY = this.oldOffsetY;
      oldParent.addChild(node, this.oldIndex);
    }
  }
}

export class RepositionNodeCommand implements MindMapCommand {
  readonly description: string;
  readonly timestamp = new Date().toISOString();
  private readonly document: MindMapDocument;
  private readonly nodeId: NodeId;
  private readonly nextOffsetX: number;
  private readonly nextOffsetY: number;
  private prevOffsetX?: number;
  private prevOffsetY?: number;

  constructor(document: MindMapDocument, nodeId: NodeId, offsetX: number, offsetY: number) {
    this.document = document;
    this.nodeId = nodeId;
    this.nextOffsetX = Math.round(offsetX);
    this.nextOffsetY = Math.round(offsetY);
    const node = document.findNode(nodeId);
    this.prevOffsetX = node?.metadata.offsetX;
    this.prevOffsetY = node?.metadata.offsetY;
    this.description = `Drag "${node?.text ?? nodeId}"`;
  }

  execute(): void {
    const node = this.document.findNode(this.nodeId);
    if (!node) {
      throw new Error(`Node "${this.nodeId}" not found.`);
    }
    node.metadata.offsetX = this.nextOffsetX === 0 ? undefined : this.nextOffsetX;
    node.metadata.offsetY = this.nextOffsetY === 0 ? undefined : this.nextOffsetY;
  }

  undo(): void {
    const node = this.document.findNode(this.nodeId);
    if (node) {
      node.metadata.offsetX = this.prevOffsetX;
      node.metadata.offsetY = this.prevOffsetY;
    }
  }
}

export class ResizeNodeCommand implements MindMapCommand {
  readonly description: string;
  readonly timestamp = new Date().toISOString();
  private readonly document: MindMapDocument;
  private readonly nodeId: NodeId;
  private readonly nextWidth: number;
  private readonly nextHeight: number;
  private readonly prevWidth?: number;
  private readonly prevHeight?: number;

  constructor(document: MindMapDocument, nodeId: NodeId, width: number, height: number) {
    this.document = document;
    this.nodeId = nodeId;
    this.nextWidth = Math.round(width);
    this.nextHeight = Math.round(height);
    const node = document.findNode(nodeId);
    this.prevWidth = node?.metadata.width;
    this.prevHeight = node?.metadata.height;
    this.description = `Resize "${node?.text ?? nodeId}"`;
  }

  execute(): void {
    const node = this.document.findNode(this.nodeId);
    if (!node) {
      throw new Error(`Node "${this.nodeId}" not found.`);
    }
    node.metadata.width = this.nextWidth;
    node.metadata.height = this.nextHeight;
  }

  undo(): void {
    const node = this.document.findNode(this.nodeId);
    if (node) {
      node.metadata.width = this.prevWidth;
      node.metadata.height = this.prevHeight;
    }
  }
}

export class DetachNodeCommand implements MindMapCommand {
  readonly description: string;
  readonly timestamp = new Date().toISOString();
  private readonly document: MindMapDocument;
  private readonly nodeId: NodeId;
  private readonly anchorX: number;
  private readonly anchorY: number;
  private oldParentId: NodeId | null = null;
  private oldIndex = -1;
  private oldOffsetX?: number;
  private oldOffsetY?: number;

  constructor(document: MindMapDocument, nodeId: NodeId, anchorX: number, anchorY: number) {
    this.document = document;
    this.nodeId = nodeId;
    this.anchorX = Math.round(anchorX);
    this.anchorY = Math.round(anchorY);
    const node = document.findNode(nodeId);
    this.description = `Detach "${node?.text ?? nodeId}"`;
  }

  execute(): void {
    const node = this.document.findNode(this.nodeId);
    if (!node) {
      throw new Error(`Node "${this.nodeId}" not found.`);
    }
    const parent = node.getParent();
    if (!(parent instanceof IdeaNode)) {
      throw new Error('Cannot detach root node.');
    }
    this.oldParentId = parent.id;
    this.oldIndex = parent.getChildIndex(node.id);
    this.oldOffsetX = node.metadata.offsetX;
    this.oldOffsetY = node.metadata.offsetY;

    parent.removeChild(node.id);
    node.metadata.floating = true;
    node.metadata.offsetX = this.anchorX;
    node.metadata.offsetY = this.anchorY;
    this.document.root.addChild(node);
  }

  undo(): void {
    if (!this.oldParentId) {
      return;
    }
    const node = this.document.findNode(this.nodeId);
    const oldParent = this.document.findNode(this.oldParentId);
    if (!node || !(oldParent instanceof IdeaNode)) {
      return;
    }
    this.document.root.removeChild(node.id);
    node.metadata.floating = undefined;
    node.metadata.offsetX = this.oldOffsetX;
    node.metadata.offsetY = this.oldOffsetY;
    oldParent.addChild(node, this.oldIndex);
  }
}

export class ResetPositionsCommand implements MindMapCommand {
  readonly description = 'Auto-align node positions';
  readonly timestamp = new Date().toISOString();
  private readonly document: MindMapDocument;
  private readonly previousOffsets = new Map<NodeId, { offsetX?: number; offsetY?: number }>();

  constructor(document: MindMapDocument) {
    this.document = document;
  }

  execute(): void {
    this.previousOffsets.clear();
    this.document.root.traverse((node) => {
      if (node.metadata.floating) {
        return;
      }
      if (node.metadata.offsetX !== undefined || node.metadata.offsetY !== undefined) {
        this.previousOffsets.set(node.id, {
          offsetX: node.metadata.offsetX,
          offsetY: node.metadata.offsetY,
        });
        node.metadata.offsetX = undefined;
        node.metadata.offsetY = undefined;
      }
    });
  }

  undo(): void {
    for (const [id, saved] of this.previousOffsets.entries()) {
      const node = this.document.findNode(id);
      if (node) {
        node.metadata.offsetX = saved.offsetX;
        node.metadata.offsetY = saved.offsetY;
      }
    }
  }
}

/**
 * Deep-clones a node (and its full subtree) with fresh IDs and inserts it
 * right after the source node as an undoable operation.
 */
export class DuplicateSubtreeCommand implements MindMapCommand {
  readonly description: string;
  readonly timestamp = new Date().toISOString();
  private readonly document: MindMapDocument;
  private readonly sourceNodeId: NodeId;
  private readonly idGenerator: IdGenerator;
  private clonedNode: MindMapComponent | null = null;
  private parentId: NodeId | null = null;
  private insertIndex = -1;

  constructor(document: MindMapDocument, sourceNodeId: NodeId, idGenerator: IdGenerator) {
    this.document = document;
    this.sourceNodeId = sourceNodeId;
    this.idGenerator = idGenerator;
    const source = document.findNode(sourceNodeId);
    this.description = `Duplicate "${source?.text ?? sourceNodeId}"`;
  }

  getClonedNodeId(): NodeId | null {
    return this.clonedNode?.id ?? null;
  }

  execute(): void {
    const source = this.document.findNode(this.sourceNodeId);
    if (!source) {
      throw new Error(`Node "${this.sourceNodeId}" not found.`);
    }
    const parent = source.getParent();
    if (!(parent instanceof IdeaNode)) {
      throw new Error('Cannot duplicate root node.');
    }

    if (!this.clonedNode) {
      this.clonedNode = cloneSubtree(source, this.idGenerator, ' (Copy)');
      if (source.metadata.floating) {
        this.clonedNode.metadata.floating = true;
        this.clonedNode.metadata.offsetX = (source.metadata.offsetX ?? 0) + 40;
        this.clonedNode.metadata.offsetY = (source.metadata.offsetY ?? 0) + 40;
      }
    }
    this.parentId = parent.id;
    this.insertIndex = parent.getChildIndex(source.id) + 1;
    parent.addChild(this.clonedNode, this.insertIndex);
  }

  undo(): void {
    if (!this.clonedNode || !this.parentId) {
      return;
    }
    const parent = this.document.findNode(this.parentId);
    if (parent instanceof IdeaNode) {
      parent.removeChild(this.clonedNode.id);
    }
  }
}

export class ToggleCollapseCommand implements MindMapCommand {
  readonly description: string;
  readonly timestamp = new Date().toISOString();
  private readonly document: MindMapDocument;
  private readonly nodeId: NodeId;
  private readonly nextCollapsed: boolean;
  private readonly prevCollapsed: boolean;

  constructor(document: MindMapDocument, nodeId: NodeId) {
    this.document = document;
    this.nodeId = nodeId;
    const node = document.findNode(nodeId);
    this.prevCollapsed = Boolean(node?.metadata.collapsed);
    this.nextCollapsed = !this.prevCollapsed;
    this.description = `${this.nextCollapsed ? 'Collapse' : 'Expand'} "${node?.text ?? nodeId}"`;
  }

  execute(): void {
    const node = this.document.findNode(this.nodeId);
    if (node) {
      node.metadata.collapsed = this.nextCollapsed;
    }
  }

  undo(): void {
    const node = this.document.findNode(this.nodeId);
    if (node) {
      node.metadata.collapsed = this.prevCollapsed;
    }
  }
}
