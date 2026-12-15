import type { MindMapDocument } from '../../domain/MindMapDocument';
import type { NodeId, NodeKind } from '../../domain/types';

/**
 * CHAIN OF RESPONSIBILITY PATTERN
 *
 * Validates mind-map operations through an ordered pipeline of single-purpose
 * handlers before any mutating Command is executed. Any handler can reject an
 * invalid request with a clear reason or forward it to the next validator.
 */
export type ValidationRequest =
  | { action: 'add'; document: MindMapDocument; parentId: NodeId; kind: NodeKind; text: string }
  | { action: 'edit'; document: MindMapDocument; nodeId: NodeId; text: string }
  | { action: 'delete'; document: MindMapDocument; nodeId: NodeId }
  | { action: 'move'; document: MindMapDocument; nodeId: NodeId; newParentId: NodeId; targetIndex?: number }
  | { action: 'duplicate'; document: MindMapDocument; nodeId: NodeId };

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  failedValidator?: string;
}

export abstract class OperationValidator {
  private nextHandler: OperationValidator | null = null;

  setNext(handler: OperationValidator): OperationValidator {
    this.nextHandler = handler;
    return handler;
  }

  validate(request: ValidationRequest): ValidationResult {
    const result = this.check(request);
    if (!result.valid) {
      return result;
    }
    if (this.nextHandler) {
      return this.nextHandler.validate(request);
    }
    return { valid: true };
  }

  protected abstract check(request: ValidationRequest): ValidationResult;
}

/** Ensures referenced node(s) exist in the document tree. */
export class NodeExistsValidator extends OperationValidator {
  protected check(request: ValidationRequest): ValidationResult {
    if (request.action === 'add') {
      if (!request.document.findNode(request.parentId)) {
        return {
          valid: false,
          reason: `Parent node "${request.parentId}" does not exist.`,
          failedValidator: 'NodeExistsValidator',
        };
      }
      return { valid: true };
    }

    if (!request.document.findNode(request.nodeId)) {
      return {
        valid: false,
        reason: `Node "${request.nodeId}" does not exist.`,
        failedValidator: 'NodeExistsValidator',
      };
    }

    if (request.action === 'move' && !request.document.findNode(request.newParentId)) {
      return {
        valid: false,
        reason: `Target parent "${request.newParentId}" does not exist.`,
        failedValidator: 'NodeExistsValidator',
      };
    }

    return { valid: true };
  }
}

/** Prevents deleting, reparenting, or duplicating the root node. */
export class RootProtectionValidator extends OperationValidator {
  protected check(request: ValidationRequest): ValidationResult {
    if (
      (request.action === 'delete' || request.action === 'move' || request.action === 'duplicate') &&
      request.nodeId === request.document.root.id
    ) {
      return {
        valid: false,
        reason: `Cannot ${request.action} the root node.`,
        failedValidator: 'RootProtectionValidator',
      };
    }
    return { valid: true };
  }
}

/** Prevents adding or moving children under a terminal NoteLeaf node. */
export class LeafParentValidator extends OperationValidator {
  protected check(request: ValidationRequest): ValidationResult {
    const targetParentId =
      request.action === 'add'
        ? request.parentId
        : request.action === 'move'
          ? request.newParentId
          : null;

    if (!targetParentId) {
      return { valid: true };
    }

    const parent = request.document.findNode(targetParentId);
    if (parent && !parent.isComposite()) {
      return {
        valid: false,
        reason: `"${parent.text}" is a terminal note leaf and cannot have child nodes.`,
        failedValidator: 'LeafParentValidator',
      };
    }
    return { valid: true };
  }
}

/** Prevents reparenting a node into itself or any of its own descendants (tree acyclicity). */
export class CyclePreventionValidator extends OperationValidator {
  protected check(request: ValidationRequest): ValidationResult {
    if (request.action !== 'move') {
      return { valid: true };
    }

    if (request.nodeId === request.newParentId) {
      return {
        valid: false,
        reason: 'Cannot move a node into itself.',
        failedValidator: 'CyclePreventionValidator',
      };
    }

    const node = request.document.findNode(request.nodeId);
    if (node && node.isAncestorOf(request.newParentId)) {
      return {
        valid: false,
        reason: `Cannot move "${node.text}" into one of its own descendants.`,
        failedValidator: 'CyclePreventionValidator',
      };
    }

    return { valid: true };
  }
}

/** Ensures node text labels are non-empty after trimming. */
export class NonEmptyTextValidator extends OperationValidator {
  protected check(request: ValidationRequest): ValidationResult {
    if ((request.action === 'add' || request.action === 'edit') && request.text.trim().length === 0) {
      return {
        valid: false,
        reason: 'Node text cannot be empty.',
        failedValidator: 'NonEmptyTextValidator',
      };
    }
    return { valid: true };
  }
}

export function createDefaultValidationChain(): OperationValidator {
  const exists = new NodeExistsValidator();
  const rootProtection = new RootProtectionValidator();
  const leafParent = new LeafParentValidator();
  const cyclePrevention = new CyclePreventionValidator();
  const nonEmptyText = new NonEmptyTextValidator();

  exists
    .setNext(rootProtection)
    .setNext(leafParent)
    .setNext(cyclePrevention)
    .setNext(nonEmptyText);

  return exists;
}
