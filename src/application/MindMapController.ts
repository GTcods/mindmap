import { UniqueIdGenerator, type IdGenerator } from '../domain/IdGenerator';
import type { MindMapDocument } from '../domain/MindMapDocument';
import { createNode } from '../domain/nodeOperations';
import { createTemplateDocument, type TemplateId } from '../domain/templates';
import type { DocumentStats, LayoutKind, NodeId, NodeKind, StyleKind } from '../domain/types';
import { validateOperation, type OperationRequest, type ValidationResult } from '../domain/validation';
import { FormatAdapterRegistry, type FormatId, type MindMapFormatAdapter } from '../patterns/adapter/FormatAdapter';
import {
  createLayoutEngine,
  type LiveDragOffset,
  type LiveResizeState,
  type MindMapLayout,
} from '../patterns/bridge/LayoutEngine';
import { createRenderStyle } from '../patterns/bridge/RenderStyle';
import type { SceneGraph } from '../patterns/bridge/SceneGraph';
import { CommandHistory, type HistoryEntry } from '../patterns/command/CommandHistory';
import {
  AddNodeCommand,
  DeleteNodeCommand,
  DetachNodeCommand,
  DuplicateSubtreeCommand,
  EditNodeCommand,
  MoveNodeCommand,
  RepositionNodeCommand,
  ResetPositionsCommand,
  ResizeNodeCommand,
  ToggleCollapseCommand,
} from '../patterns/command/commands';
import type { MindMapComponent } from '../patterns/composite/MindMapComponent';
import { IdeaNode } from '../patterns/composite/IdeaNode';
import { MindMapEventBus, type EventObserver } from '../patterns/observer/EventBus';

export interface ControllerOptions {
  document?: MindMapDocument;
  idGenerator?: IdGenerator;
  layout?: LayoutKind;
  style?: StyleKind;
}

/**
 * Application Controller coordinating the 5 core GoF design patterns
 * (Composite, Command, Observer, Bridge, Adapter) in a pure, dependency-injected,
 * framework-agnostic TypeScript facade.
 */
export class MindMapController {
  readonly eventBus = new MindMapEventBus();
  readonly history = new CommandHistory();
  readonly adapters: FormatAdapterRegistry;
  private readonly idGenerator: IdGenerator;

  private document: MindMapDocument;
  private selectedId: NodeId | null;
  private layoutKind: LayoutKind;
  private styleKind: StyleKind;
  private layoutEngine: MindMapLayout;

  constructor(options: ControllerOptions = {}) {
    this.idGenerator = options.idGenerator ?? new UniqueIdGenerator();
    this.adapters = new FormatAdapterRegistry(this.idGenerator);

    this.document = options.document ?? createTemplateDocument('starter', this.idGenerator);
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

  getSceneGraph(
    liveDrag?: LiveDragOffset | null,
    liveResize?: LiveResizeState | null,
  ): SceneGraph {
    return this.layoutEngine.render(this.document.root, liveDrag, liveResize);
  }

  hasCustomPositions(): boolean {
    let custom = false;
    this.document.root.traverse((node) => {
      if (node.metadata.floating) {
        return;
      }
      if (node.metadata.offsetX !== undefined || node.metadata.offsetY !== undefined) {
        custom = true;
      }
    });
    return custom;
  }

  isDescendant(ancestorId: NodeId, candidateId: NodeId): boolean {
    const ancestor = this.document.findNode(ancestorId);
    return ancestor ? ancestor.isAncestorOf(candidateId) : false;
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
    const node = createNode(
      kind,
      {
        text,
        depth: parent.getDepth() + 1,
        metadata:
          kind === 'idea' && parent.getDepth() > 0 && parent.metadata.color
            ? { color: parent.metadata.color }
            : undefined,
      },
      this.idGenerator,
    );

    const cmd = new AddNodeCommand(this.document, parentId, node, index);
    this.history.execute(cmd);
    this.selectedId = node.id;
    this.emitMutation(cmd.description);
    return node.id;
  }

  addFloatingNote(x: number, y: number, text = 'Sticky note'): NodeId | null {
    const validation = this.validate({
      action: 'add',
      document: this.document,
      parentId: this.document.root.id,
      kind: 'note',
      text,
    });
    if (!validation.valid) {
      return null;
    }

    const note = createNode(
      'note',
      {
        text,
        depth: 1,
        metadata: {
          color: '#eab308',
          floating: true,
          offsetX: Math.round(x),
          offsetY: Math.round(y),
        },
      },
      this.idGenerator,
    );

    const cmd = new AddNodeCommand(this.document, this.document.root.id, note);
    this.history.execute(cmd);
    this.selectedId = note.id;
    this.emitMutation(cmd.description);
    return note.id;
  }

  addIdeaAt(x: number, y: number, text = 'New Idea'): NodeId | null {
    const validation = this.validate({
      action: 'add',
      document: this.document,
      parentId: this.document.root.id,
      kind: 'idea',
      text,
    });
    if (!validation.valid) {
      return null;
    }

    const standaloneColors = ['#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#4f46e5'];
    const floatingCount = this.document.root
      .getChildren()
      .filter((c) => c.metadata.floating && c.kind === 'idea').length;
    const color = standaloneColors[floatingCount % standaloneColors.length];

    const node = createNode(
      'idea',
      {
        text,
        depth: 0,
        metadata: {
          color,
          floating: true,
          offsetX: Math.round(x),
          offsetY: Math.round(y),
        },
      },
      this.idGenerator,
    );

    const cmd = new AddNodeCommand(this.document, this.document.root.id, node);
    this.history.execute(cmd);
    this.selectedId = node.id;
    this.emitMutation(cmd.description);
    return node.id;
  }

  addStandaloneNode(kind: NodeKind, text?: string): NodeId | null {
    const scene = this.layoutEngine.render(this.document.root);
    const floatingCount = this.document.root
      .getChildren()
      .filter((c) => c.metadata.floating).length;
    const x = Math.round(scene.bounds.minX + 120 + (floatingCount % 4) * 170);
    const y = Math.round(scene.bounds.maxY + 95);
    return kind === 'note'
      ? this.addFloatingNote(x, y, text ?? 'Sticky note')
      : this.addIdeaAt(x, y, text ?? 'New Idea');
  }

  detachNode(nodeId: NodeId): boolean {
    const node = this.document.findNode(nodeId);
    if (!node || node.isRoot() || node.metadata.floating) {
      return false;
    }
    const scene = this.layoutEngine.render(this.document.root);
    const pos = scene.nodes.find((n) => n.id === nodeId);
    const anchorX = (pos?.x ?? 0) + 40;
    const anchorY = (pos?.y ?? 0) + 40;
    const cmd = new DetachNodeCommand(this.document, nodeId, anchorX, anchorY);
    this.history.execute(cmd);
    this.emitMutation(cmd.description);
    return true;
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
      targetIndex === undefined &&
      !node?.metadata.floating
    ) {
      return false;
    }

    const cmd = new MoveNodeCommand(this.document, nodeId, newParentId, targetIndex);
    this.history.execute(cmd);
    this.selectedId = nodeId;
    this.emitMutation(cmd.description);
    return true;
  }

  repositionNode(nodeId: NodeId, deltaX: number, deltaY: number): boolean {
    const node = this.document.findNode(nodeId);
    if (!node) {
      return false;
    }
    const roundedDx = Math.round(deltaX);
    const roundedDy = Math.round(deltaY);
    if (roundedDx === 0 && roundedDy === 0) {
      return false;
    }
    const nextX = (node.metadata.offsetX ?? 0) + roundedDx;
    const nextY = (node.metadata.offsetY ?? 0) + roundedDy;
    const cmd = new RepositionNodeCommand(this.document, nodeId, nextX, nextY);
    this.history.execute(cmd);
    this.emitMutation(cmd.description);
    return true;
  }

  resizeNode(nodeId: NodeId, width: number, height: number): boolean {
    const node = this.document.findNode(nodeId);
    if (!node) {
      return false;
    }
    const minW = node.kind === 'note' ? 104 : 100;
    const maxW = node.kind === 'note' ? 380 : 440;
    const minH = node.kind === 'note' ? 84 : 36;
    const maxH = node.kind === 'note' ? 340 : 240;

    const clampedW = Math.round(Math.min(maxW, Math.max(minW, width)));
    const clampedH = Math.round(Math.min(maxH, Math.max(minH, height)));

    if (node.metadata.width === clampedW && node.metadata.height === clampedH) {
      return false;
    }

    const cmd = new ResizeNodeCommand(this.document, nodeId, clampedW, clampedH);
    this.history.execute(cmd);
    this.emitMutation(cmd.description);
    return true;
  }

  resetPositions(): boolean {
    if (!this.hasCustomPositions()) {
      return false;
    }
    const cmd = new ResetPositionsCommand(this.document);
    this.history.execute(cmd);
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
    this.document.root.traverse((node) => {
      if (node.metadata.floating) {
        return;
      }
      node.metadata.offsetX = undefined;
      node.metadata.offsetY = undefined;
    });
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
    this.replaceDocument(
      createTemplateDocument(templateId, this.idGenerator),
      `Load template: ${templateId}`,
    );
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

  private validate(request: OperationRequest): ValidationResult {
    const result = validateOperation(request);
    if (!result.valid) {
      this.eventBus.notify({
        type: 'validation:failed',
        message: result.reason ?? 'Operation rejected.',
        rule: result.rule ?? 'Validation',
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
