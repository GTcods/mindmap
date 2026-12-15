import { UniqueIdGenerator, type IdGenerator } from '../domain/IdGenerator';
import type { MindMapDocument } from '../domain/MindMapDocument';
import type { DocumentStats, LayoutKind, NodeId, NodeKind, StyleKind } from '../domain/types';
import { FormatAdapterRegistry, type FormatId, type MindMapFormatAdapter } from '../patterns/adapter/FormatAdapter';
import { createLayoutEngine, type MindMapLayout } from '../patterns/bridge/LayoutEngine';
import { createRenderStyle } from '../patterns/bridge/RenderStyle';
import type { SceneGraph } from '../patterns/bridge/SceneGraph';
import { MindMapDirector, type TemplateId } from '../patterns/builder/MindMapDirector';
import {
  createDefaultValidationChain,
  type OperationValidator,
  type ValidationRequest,
  type ValidationResult,
} from '../patterns/chain/ValidationChain';
import { CommandHistory, type HistoryEntry } from '../patterns/command/CommandHistory';
import {
  AddNodeCommand,
  DeleteNodeCommand,
  DuplicateSubtreeCommand,
  EditNodeCommand,
  MoveNodeCommand,
  ToggleCollapseCommand,
} from '../patterns/command/commands';
import type { MindMapComponent } from '../patterns/composite/MindMapComponent';
import { IdeaNode } from '../patterns/composite/IdeaNode';
import { NodeFactoryRegistry } from '../patterns/factory/NodeFactory';
import { MindMapEventBus, type EventObserver } from '../patterns/observer/EventBus';

export interface ControllerOptions {
  document?: MindMapDocument;
  idGenerator?: IdGenerator;
  layout?: LayoutKind;
  style?: StyleKind;
}

/**
 * Application Controller coordinating all 9 GoF design patterns in a pure,
 * dependency-injected, framework-agnostic TypeScript facade.
 */
export class MindMapController {
  readonly eventBus = new MindMapEventBus();
  readonly history = new CommandHistory();
  readonly validatorChain: OperationValidator;
  readonly factory: NodeFactoryRegistry;
  readonly director: MindMapDirector;
  readonly adapters: FormatAdapterRegistry;
  private readonly idGenerator: IdGenerator;

  private document: MindMapDocument;
  private selectedId: NodeId | null;
  private layoutKind: LayoutKind;
  private styleKind: StyleKind;
  private layoutEngine: MindMapLayout;

  constructor(options: ControllerOptions = {}) {
    this.idGenerator = options.idGenerator ?? new UniqueIdGenerator();
    this.factory = new NodeFactoryRegistry(this.idGenerator);
    this.director = new MindMapDirector(this.idGenerator);
    this.adapters = new FormatAdapterRegistry(this.idGenerator);
    this.validatorChain = createDefaultValidationChain();

    this.document = options.document ?? this.director.createStarterMap();
    this.selectedId = this.document.root.id;
    this.layoutKind = options.layout ?? 'horizontal';
    this.styleKind = options.style ?? 'organic';
    this.layoutEngine = createLayoutEngine(this.layoutKind, this.styleKind);
  }

  subscribe(observer: EventObserver): () => void {
    return this.eventBus.subscribe(observer);
  }

  getDocument(): MindMapDocument {
    return this.document;
  }

  getSelectedId(): NodeId | null {
    return this.selectedId;
  }

  getSelectedNode(): MindMapComponent | null {
    if (!this.selectedId) {
      return null;
    }
    return this.document.findNode(this.selectedId);
  }

  getLayoutKind(): LayoutKind {
    return this.layoutKind;
  }

  getStyleKind(): StyleKind {
    return this.styleKind;
  }

  getStats(): DocumentStats {
    return this.document.getStats();
  }

  getHistory(): HistoryEntry[] {
    return this.history.getEntries();
  }

  canUndo(): boolean {
    return this.history.canUndo();
  }

  canRedo(): boolean {
    return this.history.canRedo();
  }

  getSceneGraph(): SceneGraph {
    return this.layoutEngine.render(this.document.root);
  }

  getCompositeNodes(): IdeaNode[] {
    const list: IdeaNode[] = [];
    this.document.root.traverse((node) => {
      if (node instanceof IdeaNode) {
        list.push(node);
      }
    });
    return list;
  }

  selectNode(nodeId: NodeId | null): void {
    if (nodeId !== null && !this.document.findNode(nodeId)) {
      return;
    }
    this.selectedId = nodeId;
    this.eventBus.notify({ type: 'selection:changed', selectedId: this.selectedId });
  }

  addNode(parentId: NodeId, kind: NodeKind, text: string, index?: number): NodeId | null {
    const validation = this.validate({
      action: 'add',
      document: this.document,
      parentId,
      kind,
      text,
    });
    if (!validation.valid) {
      return null;
    }

    const parent = this.document.findNode(parentId)!;
    const node = this.factory.create(kind, {
      text,
      depth: parent.getDepth() + 1,
      metadata:
        kind === 'idea' && parent.getDepth() > 0 && parent.metadata.color
          ? { color: parent.metadata.color }
          : undefined,
    });

    const cmd = new AddNodeCommand(this.document, parentId, node, index);
    this.history.execute(cmd);
    this.selectedId = node.id;
    this.emitMutation(cmd.description);
    return node.id;
  }

  addSibling(referenceNodeId: NodeId, kind: NodeKind, text: string): NodeId | null {
    const ref = this.document.findNode(referenceNodeId);
    if (!ref) {
      return null;
    }
    const parent = ref.getParent();
    if (!(parent instanceof IdeaNode)) {
      // If root is selected, add as a child instead
      return this.addNode(ref.id, kind, text);
    }
    const idx = parent.getChildIndex(ref.id) + 1;
    return this.addNode(parent.id, kind, text, idx);
  }

  editNode(nodeId: NodeId, updates: { text?: string; color?: string }): boolean {
    const node = this.document.findNode(nodeId);
    const nextText = updates.text !== undefined ? updates.text : node?.text ?? '';
    const validation = this.validate({
      action: 'edit',
      document: this.document,
      nodeId,
      text: nextText,
    });
    if (!validation.valid) {
      return false;
    }

    if (
      node &&
      nextText.trim() === node.text &&
      (updates.color === undefined || updates.color === node.metadata.color)
    ) {
      return true;
    }

    const cmd = new EditNodeCommand(this.document, nodeId, updates);
    this.history.execute(cmd);
    this.emitMutation(cmd.description);
    return true;
  }

  deleteNode(nodeId: NodeId): boolean {
    const validation = this.validate({
      action: 'delete',
      document: this.document,
      nodeId,
    });
    if (!validation.valid) {
      return false;
    }

    const target = this.document.findNode(nodeId);
    const fallbackSelection = target?.getParent()?.id ?? this.document.root.id;

    const cmd = new DeleteNodeCommand(this.document, nodeId);
    this.history.execute(cmd);
    if (this.selectedId && !this.document.findNode(this.selectedId)) {
      this.selectedId = fallbackSelection;
    }
    this.emitMutation(cmd.description);
    return true;
  }

  moveNode(nodeId: NodeId, newParentId: NodeId, targetIndex?: number): boolean {
    const validation = this.validate({
      action: 'move',
      document: this.document,
      nodeId,
      newParentId,
      targetIndex,
    });
    if (!validation.valid) {
      return false;
    }

    const node = this.document.findNode(nodeId);
    const currentParent = node?.getParent();
    if (
      currentParent instanceof IdeaNode &&
      currentParent.id === newParentId &&
      targetIndex === undefined
    ) {
      return false;
    }

    const cmd = new MoveNodeCommand(this.document, nodeId, newParentId, targetIndex);
    this.history.execute(cmd);
    this.selectedId = nodeId;
    this.emitMutation(cmd.description);
    return true;
  }

  reorderSibling(nodeId: NodeId, delta: -1 | 1): boolean {
    const node = this.document.findNode(nodeId);
    const parent = node?.getParent();
    if (!node || !(parent instanceof IdeaNode)) {
      return false;
    }
    const currentIndex = parent.getChildIndex(node.id);
    const nextIndex = currentIndex + delta;
    if (nextIndex < 0 || nextIndex >= parent.getChildren().length) {
      return false;
    }
    return this.moveNode(node.id, parent.id, nextIndex);
  }

  duplicateNode(nodeId: NodeId): NodeId | null {
    const validation = this.validate({
      action: 'duplicate',
      document: this.document,
      nodeId,
    });
    if (!validation.valid) {
      return null;
    }

    const cmd = new DuplicateSubtreeCommand(this.document, nodeId, this.idGenerator);
    this.history.execute(cmd);
    const clonedId = cmd.getClonedNodeId();
    if (clonedId) {
      this.selectedId = clonedId;
    }
    this.emitMutation(cmd.description);
    return clonedId;
  }

  toggleCollapse(nodeId: NodeId): boolean {
    const node = this.document.findNode(nodeId);
    if (!node || !node.isComposite() || node.getChildren().length === 0) {
      return false;
    }
    const cmd = new ToggleCollapseCommand(this.document, nodeId);
    this.history.execute(cmd);
    this.emitMutation(cmd.description);
    return true;
  }

  undo(): boolean {
    const undone = this.history.undo();
    if (!undone) {
      return false;
    }
    if (this.selectedId && !this.document.findNode(this.selectedId)) {
      this.selectedId = this.document.root.id;
    }
    this.emitMutation(`Undo: ${undone.description}`);
    return true;
  }

  redo(): boolean {
    const redone = this.history.redo();
    if (!redone) {
      return false;
    }
    this.emitMutation(`Redo: ${redone.description}`);
    return true;
  }

  setLayout(layout: LayoutKind): void {
    if (this.layoutKind === layout) {
      return;
    }
    this.layoutKind = layout;
    this.layoutEngine = createLayoutEngine(this.layoutKind, this.styleKind);
    this.eventBus.notify({
      type: 'view:changed',
      layout: this.layoutKind,
      style: this.styleKind,
    });
  }

  setStyle(style: StyleKind): void {
    if (this.styleKind === style) {
      return;
    }
    this.styleKind = style;
    this.layoutEngine.setStyle(createRenderStyle(style));
    this.eventBus.notify({
      type: 'view:changed',
      layout: this.layoutKind,
      style: this.styleKind,
    });
  }

  loadTemplate(templateId: TemplateId): void {
    this.replaceDocument(this.director.createTemplate(templateId), `Load template: ${templateId}`);
  }

  replaceDocument(newDoc: MindMapDocument, reason = 'Replace document'): void {
    this.document = newDoc;
    this.selectedId = newDoc.root.id;
    this.history.clear();
    this.emitMutation(reason);
  }

  exportDocument(format: FormatId): string {
    return this.adapters.get(format).export(this.document);
  }

  importDocument(format: FormatId, raw: string): void {
    const imported = this.adapters.get(format).import(raw);
    this.replaceDocument(imported, `Import ${format}`);
  }

  getAvailableFormats(): MindMapFormatAdapter[] {
    return this.adapters.list();
  }

  private validate(request: ValidationRequest): ValidationResult {
    const result = this.validatorChain.validate(request);
    if (!result.valid) {
      this.eventBus.notify({
        type: 'validation:failed',
        message: result.reason ?? 'Operation rejected.',
        validator: result.failedValidator ?? 'ValidationChain',
      });
    }
    return result;
  }

  private emitMutation(reason: string): void {
    this.eventBus.notify({ type: 'tree:changed', reason });
    this.eventBus.notify({ type: 'selection:changed', selectedId: this.selectedId });
    this.eventBus.notify({
      type: 'history:changed',
      canUndo: this.history.canUndo(),
      canRedo: this.history.canRedo(),
    });
  }
}
