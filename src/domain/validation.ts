import type { MindMapDocument } from './MindMapDocument';
import type { NodeId, NodeKind } from './types';

export type OperationRequest =
  | { action: 'add'; document: MindMapDocument; parentId: NodeId; kind: NodeKind; text: string }
  | { action: 'edit'; document: MindMapDocument; nodeId: NodeId; text: string }
  | { action: 'delete'; document: MindMapDocument; nodeId: NodeId }
  | { action: 'move'; document: MindMapDocument; nodeId: NodeId; newParentId: NodeId; targetIndex?: number }
  | { action: 'duplicate'; document: MindMapDocument; nodeId: NodeId };

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  rule?: string;
}

/**
 * Validates tree invariants before any mutating Command executes.
 */
export function validateOperation(request: OperationRequest): ValidationResult {
  if (request.action === 'add') {
    const parent = request.document.findNode(request.parentId);
    if (!parent) {
      return { valid: false, reason: `Parent node "${request.parentId}" does not exist.`, rule: 'NodeExists' };
    }
    if (!parent.isComposite()) {
      return {
        valid: false,
        reason: `"${parent.text}" is a terminal note leaf and cannot have child nodes.`,
        rule: 'LeafParent',
      };
    }
    if (request.text.trim().length === 0) {
      return { valid: false, reason: 'Node text cannot be empty.', rule: 'NonEmptyText' };
    }
    return { valid: true };
  }

  const node = request.document.findNode(request.nodeId);
  if (!node) {
    return { valid: false, reason: `Node "${request.nodeId}" does not exist.`, rule: 'NodeExists' };
  }

  if (request.action === 'edit') {
    if (request.text.trim().length === 0) {
      return { valid: false, reason: 'Node text cannot be empty.', rule: 'NonEmptyText' };
    }
    return { valid: true };
  }

  if (request.nodeId === request.document.root.id) {
    return {
      valid: false,
      reason: `Cannot ${request.action} the root node.`,
      rule: 'RootProtection',
    };
  }

  if (request.action === 'move') {
    const targetParent = request.document.findNode(request.newParentId);
    if (!targetParent) {
      return {
        valid: false,
        reason: `Target parent "${request.newParentId}" does not exist.`,
        rule: 'NodeExists',
      };
    }
    if (!targetParent.isComposite()) {
      return {
        valid: false,
        reason: `"${targetParent.text}" is a terminal note leaf and cannot have child nodes.`,
        rule: 'LeafParent',
      };
    }
    if (request.nodeId === request.newParentId) {
      return { valid: false, reason: 'Cannot move a node into itself.', rule: 'CyclePrevention' };
    }
    if (node.isAncestorOf(request.newParentId)) {
      return {
        valid: false,
        reason: `Cannot move "${node.text}" into one of its own descendants.`,
        rule: 'CyclePrevention',
      };
    }
  }

  return { valid: true };
}
