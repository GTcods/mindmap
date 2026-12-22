import { describe, expect, it } from 'vitest';
import { MindMapController } from '../src/application/MindMapController';
import { SequentialIdGenerator } from '../src/domain/IdGenerator';
import { cloneSubtree, createNode } from '../src/domain/nodeOperations';
import { buildDocumentFromBlueprint, createTemplateDocument } from '../src/domain/templates';
import { validateOperation } from '../src/domain/validation';
import { JsonFormatAdapter } from '../src/patterns/adapter/JsonFormatAdapter';
import { MarkdownOutlineAdapter } from '../src/patterns/adapter/MarkdownOutlineAdapter';
import { MermaidMindmapAdapter } from '../src/patterns/adapter/MermaidMindmapAdapter';
import { createLayoutEngine } from '../src/patterns/bridge/LayoutEngine';
import { IdeaNode } from '../src/patterns/composite/IdeaNode';
import { NoteLeaf } from '../src/patterns/composite/NoteLeaf';
import type { MindMapEvent } from '../src/patterns/observer/EventBus';

describe('Mind-Map Architecture & Design Patterns Suite', () => {
  it('Composite: builds uniform tree of IdeaNodes and terminal NoteLeaves', () => {
    const idGen = new SequentialIdGenerator();
    const root = createNode('idea', { text: 'Root', depth: 0 }, idGen) as IdeaNode;
    const branch = createNode('idea', { text: 'Branch A', depth: 1 }, idGen) as IdeaNode;
    const leaf = createNode('note', { text: 'Reference link', depth: 2 }, idGen);

    root.addChild(branch);
    branch.addChild(leaf);

    expect(root.isComposite()).toBe(true);
    expect(leaf).toBeInstanceOf(NoteLeaf);
    expect(leaf.isComposite()).toBe(false);
    expect(leaf.getChildren()).toHaveLength(0);
    expect(root.getSubtreeSize()).toBe(3);
    expect(leaf.getDepth()).toBe(2);
    expect(root.isAncestorOf(leaf.id)).toBe(true);
    expect(root.findById(leaf.id)).toBe(leaf);
  });

  it('cloneSubtree: deep-clones an entire subtree with distinct freshly minted IDs', () => {
    const idGen = new SequentialIdGenerator();
    const doc = buildDocumentFromBlueprint(
      {
        title: 'Clone Test',
        root: {
          text: 'Central',
          children: [
            {
              text: 'Alpha',
              children: [
                { text: 'Child 1' },
                { text: 'Leaf 1', kind: 'note' },
              ],
            },
          ],
        },
      },
      idGen,
    );

    const alpha = doc.root.getChildren()[0] as IdeaNode;
    const cloned = cloneSubtree(alpha, idGen, ' (Copy)');

    expect(cloned.text).toBe('Alpha (Copy)');
    expect(cloned.id).not.toBe(alpha.id);
    expect(cloned.getSubtreeSize()).toBe(alpha.getSubtreeSize());

    const originalIds = new Set(alpha.collectSubtreeIds());
    for (const cid of cloned.collectSubtreeIds()) {
      expect(originalIds.has(cid)).toBe(false);
    }

    // Mutating clone must not affect original
    cloned.getChildren()[0].text = 'Mutated';
    expect(alpha.getChildren()[0].text).toBe('Child 1');
  });

  it('Templates: builds structured preset documents from declarative blueprints', () => {
    const patternsMap = createTemplateDocument('patterns', new SequentialIdGenerator());
    const stats = patternsMap.getStats();

    expect(patternsMap.root.text).toBe('5 Essential Patterns');
    expect(patternsMap.root.getChildren().map((c) => c.text)).toEqual([
      'Structural',
      'Behavioral',
    ]);
    expect(stats.noteCount).toBe(5);
    expect(stats.maxDepth).toBe(3);
  });

  it('Validation: blocks root deletion, leaf children, cycles, and empty labels', () => {
    const doc = buildDocumentFromBlueprint(
      {
        title: 'Validation Test',
        root: {
          text: 'Root',
          children: [
            {
              text: 'Parent',
              children: [
                { text: 'Child' },
                { text: 'Terminal Note', kind: 'note' },
              ],
            },
          ],
        },
      },
      new SequentialIdGenerator(),
    );

    const parent = doc.root.getChildren()[0];
    const child = parent.getChildren()[0];
    const note = parent.getChildren()[1];

    const delRoot = validateOperation({ action: 'delete', document: doc, nodeId: doc.root.id });
    expect(delRoot.valid).toBe(false);
    expect(delRoot.rule).toBe('RootProtection');

    const addUnderLeaf = validateOperation({
      action: 'add',
      document: doc,
      parentId: note.id,
      kind: 'idea',
      text: 'Illegal',
    });
    expect(addUnderLeaf.valid).toBe(false);
    expect(addUnderLeaf.rule).toBe('LeafParent');

    const cycleMove = validateOperation({
      action: 'move',
      document: doc,
      nodeId: parent.id,
      newParentId: child.id,
    });
    expect(cycleMove.valid).toBe(false);
    expect(cycleMove.rule).toBe('CyclePrevention');

    const emptyEdit = validateOperation({
      action: 'edit',
      document: doc,
      nodeId: child.id,
      text: '   ',
    });
    expect(emptyEdit.valid).toBe(false);
    expect(emptyEdit.rule).toBe('NonEmptyText');
  });

  it('Command + Observer: supports add, edit, move, duplicate, delete with full undo/redo and events', () => {
    const idGen = new SequentialIdGenerator();
    const doc = buildDocumentFromBlueprint(
      {
        title: 'Command Test',
        root: {
          text: 'Root',
          children: [{ text: 'A' }, { text: 'B' }],
        },
      },
      idGen,
    );
    const controller = new MindMapController({ document: doc, idGenerator: idGen });

    const observedEvents: MindMapEvent[] = [];
    controller.subscribe((evt) => observedEvents.push(evt));

    const nodeA = doc.root.getChildren()[0];
    const nodeB = doc.root.getChildren()[1];

    // Add child under A
    const childId = controller.addNode(nodeA.id, 'idea', 'A1');
    expect(childId).toBeTruthy();
    expect(nodeA.getChildren()).toHaveLength(1);

    // Move A1 from A to B
    expect(controller.moveNode(childId!, nodeB.id)).toBe(true);
    expect(nodeA.getChildren()).toHaveLength(0);
    expect(nodeB.getChildren().map((c) => c.id)).toEqual([childId]);

    // Duplicate B (clones B + A1)
    const dupId = controller.duplicateNode(nodeB.id);
    expect(dupId).toBeTruthy();
    expect(doc.root.getChildren()).toHaveLength(3);
    expect(doc.findNode(dupId!)?.getSubtreeSize()).toBe(2);

    // Undo duplicate
    expect(controller.undo()).toBe(true);
    expect(doc.root.getChildren()).toHaveLength(2);

    // Undo move (A1 returns to A)
    expect(controller.undo()).toBe(true);
    expect(nodeA.getChildren().map((c) => c.id)).toEqual([childId]);
    expect(nodeB.getChildren()).toHaveLength(0);

    // Redo move (A1 moves back to B)
    expect(controller.redo()).toBe(true);
    expect(nodeB.getChildren().map((c) => c.id)).toEqual([childId]);

    // Delete B (removes B and A1), then undo restores full subtree at original index
    expect(controller.deleteNode(nodeB.id)).toBe(true);
    expect(doc.findNode(childId!)).toBeNull();
    expect(controller.undo()).toBe(true);
    expect(doc.findNode(childId!)).not.toBeNull();
    expect(doc.root.getChildren()[1].id).toBe(nodeB.id);

    // Observer received tree, selection, and history notifications
    expect(observedEvents.some((e) => e.type === 'tree:changed')).toBe(true);
    expect(observedEvents.some((e) => e.type === 'history:changed')).toBe(true);
  });

  it('Bridge: combines all 3 layout abstractions × 3 render styles independently', () => {
    const doc = createTemplateDocument('starter', new SequentialIdGenerator());
    const layouts = ['horizontal', 'vertical', 'radial'] as const;
    const styles = ['organic', 'blueprint', 'midnight'] as const;

    for (const layout of layouts) {
      for (const style of styles) {
        const engine = createLayoutEngine(layout, style);
        const scene = engine.render(doc.root);
        expect(scene.nodes.length).toBe(doc.getStats().totalNodes);
        expect(scene.edges.length).toBe(doc.getStats().totalNodes - 1);
        expect(scene.theme.id).toBe(style);
      }
    }

    // Verify Blueprint uses orthogonal L-segments while Organic uses Bézier curves
    const organicHorizontal = createLayoutEngine('horizontal', 'organic').render(doc.root);
    const blueprintHorizontal = createLayoutEngine('horizontal', 'blueprint').render(doc.root);
    expect(organicHorizontal.edges[0].path).toContain(' C ');
    expect(blueprintHorizontal.edges[0].path).toContain(' L ');
  });

  it('Adapter: round-trips documents through JSON, Markdown Outline, and Mermaid adapters', () => {
    const original = buildDocumentFromBlueprint(
      {
        title: 'Study Plan',
        root: {
          text: 'Algorithms',
          children: [
            {
              text: 'Trees',
              children: [
                { text: 'AVL' },
                { text: 'Self-balancing BST', kind: 'note' },
              ],
            },
            { text: 'Graphs' },
          ],
        },
      },
      new SequentialIdGenerator(),
    );

    const adapters = [
      new JsonFormatAdapter(new SequentialIdGenerator()),
      new MarkdownOutlineAdapter(new SequentialIdGenerator()),
      new MermaidMindmapAdapter(new SequentialIdGenerator()),
    ];

    for (const adapter of adapters) {
      const exported = adapter.export(original);
      const reimported = adapter.import(exported);

      expect(reimported.root.text).toBe('Algorithms');
      expect(reimported.getStats()).toEqual(original.getStats());
      const trees = reimported.root.getChildren()[0];
      expect(trees.text).toBe('Trees');
      expect(trees.getChildren()[1].kind).toBe('note');
      expect(trees.getChildren()[1].text).toBe('Self-balancing BST');
    }
  });

  it('Drag repositioning: shifts node and descendants with live preview, undo/redo, and auto-align', () => {
    const idGen = new SequentialIdGenerator();
    const doc = buildDocumentFromBlueprint(
      {
        title: 'Drag Test',
        root: {
          text: 'Root',
          children: [
            {
              text: 'Branch',
              children: [{ text: 'Child' }],
            },
          ],
        },
      },
      idGen,
    );
    const controller = new MindMapController({ document: doc, idGenerator: idGen });
    const branch = doc.root.getChildren()[0];
    const child = branch.getChildren()[0];

    const before = controller.getSceneGraph();
    const branchBefore = before.nodes.find((n) => n.id === branch.id)!;
    const childBefore = before.nodes.find((n) => n.id === child.id)!;

    // Live drag preview shifts branch and child before committing
    const preview = controller.getSceneGraph({ nodeId: branch.id, dx: 40, dy: -25 });
    expect(preview.nodes.find((n) => n.id === branch.id)!.x).toBe(branchBefore.x + 40);
    expect(preview.nodes.find((n) => n.id === child.id)!.y).toBe(childBefore.y - 25);

    // Committing drag persists offset and supports undo/redo
    expect(controller.repositionNode(branch.id, 40, -25)).toBe(true);
    expect(controller.hasCustomPositions()).toBe(true);
    const after = controller.getSceneGraph();
    expect(after.nodes.find((n) => n.id === branch.id)!.x).toBe(branchBefore.x + 40);
    expect(after.nodes.find((n) => n.id === child.id)!.y).toBe(childBefore.y - 25);

    expect(controller.undo()).toBe(true);
    expect(controller.hasCustomPositions()).toBe(false);
    expect(controller.redo()).toBe(true);
    expect(controller.hasCustomPositions()).toBe(true);

    // Auto-align resets positions and is also undoable
    expect(controller.resetPositions()).toBe(true);
    expect(controller.hasCustomPositions()).toBe(false);
    expect(controller.undo()).toBe(true);
    expect(controller.hasCustomPositions()).toBe(true);
  });

  it('Sticky notes & canvas placement: creates floating notes, attaches to ideas, and places ideas at coordinates', () => {
    const idGen = new SequentialIdGenerator();
    const doc = createTemplateDocument('starter', idGen);
    const controller = new MindMapController({ document: doc, idGenerator: idGen });

    // Double-click open space creates a floating paper sticky note with no connector edge
    const noteId = controller.addFloatingNote(320, -140, 'Brainstorm idea');
    expect(noteId).toBeTruthy();

    const sceneWithFloating = controller.getSceneGraph();
    const floatingNode = sceneWithFloating.nodes.find((n) => n.id === noteId)!;
    expect(floatingNode.floating).toBe(true);
    expect(floatingNode.x).toBe(320);
    expect(floatingNode.y).toBe(-140);
    expect(floatingNode.width).toBe(138);
    expect(floatingNode.height).toBe(112);
    expect(sceneWithFloating.edges.some((e) => e.toId === noteId)).toBe(false);

    // Dragging floating sticky note onto an Idea attaches it with a connector edge (undoable)
    const firstBranch = doc.root.getChildren()[0];
    expect(controller.moveNode(noteId!, firstBranch.id)).toBe(true);
    const sceneAttached = controller.getSceneGraph();
    expect(sceneAttached.nodes.find((n) => n.id === noteId)!.floating).toBe(false);
    expect(sceneAttached.edges.some((e) => e.fromId === firstBranch.id && e.toId === noteId)).toBe(true);

    // Undo restores it back to floating at (320, -140)
    expect(controller.undo()).toBe(true);
    const sceneUndone = controller.getSceneGraph();
    const restoredNote = sceneUndone.nodes.find((n) => n.id === noteId)!;
    expect(restoredNote.floating).toBe(true);
    expect(restoredNote.x).toBe(320);
    expect(restoredNote.y).toBe(-140);

    // Creating a new idea at canvas coordinates starts its own independent tree (no edge to main root)
    const ideaId = controller.addIdeaAt(450, 220, 'Independent Root');
    expect(ideaId).toBeTruthy();
    const subChildId = controller.addNode(ideaId!, 'idea', 'Independent Child');
    expect(subChildId).toBeTruthy();

    const sceneWithIdea = controller.getSceneGraph();
    const placedIdea = sceneWithIdea.nodes.find((n) => n.id === ideaId)!;
    expect(placedIdea.floating).toBe(true);
    expect(placedIdea.x).toBe(450);
    expect(placedIdea.y).toBe(220);
    expect(sceneWithIdea.edges.some((e) => e.toId === ideaId)).toBe(false);
    expect(sceneWithIdea.edges.some((e) => e.fromId === ideaId && e.toId === subChildId)).toBe(true);

    // Dragging the independent tree onto the main tree connects the whole tree (and undo detaches it)
    expect(controller.moveNode(ideaId!, firstBranch.id)).toBe(true);
    const sceneConnected = controller.getSceneGraph();
    expect(sceneConnected.nodes.find((n) => n.id === ideaId)!.floating).toBe(false);
    expect(sceneConnected.edges.some((e) => e.fromId === firstBranch.id && e.toId === ideaId)).toBe(true);
    expect(sceneConnected.edges.some((e) => e.fromId === ideaId && e.toId === subChildId)).toBe(true);

    // Detach turns a connected branch back into its own independent tree (undoable)
    expect(controller.detachNode(ideaId!)).toBe(true);
    const sceneDetached = controller.getSceneGraph();
    expect(sceneDetached.nodes.find((n) => n.id === ideaId)!.floating).toBe(true);
    expect(sceneDetached.edges.some((e) => e.toId === ideaId)).toBe(false);
    expect(sceneDetached.edges.some((e) => e.fromId === ideaId && e.toId === subChildId)).toBe(true);
  });

  it('Resizing: resizes both ideas and sticky notes with clamping, live preview, and undo/redo', () => {
    const idGen = new SequentialIdGenerator();
    const doc = createTemplateDocument('starter', idGen);
    const controller = new MindMapController({ document: doc, idGenerator: idGen });

    const idea = doc.root.getChildren()[0];
    const noteId = controller.addFloatingNote(200, 100, 'Resizable note')!;

    // Live resize preview overrides dimensions without mutating the tree
    const preview = controller.getSceneGraph(null, { nodeId: idea.id, width: 260, height: 96 });
    const previewIdea = preview.nodes.find((n) => n.id === idea.id)!;
    expect(previewIdea.width).toBe(260);
    expect(previewIdea.height).toBe(96);

    // Commit idea resize and note resize (with bounds clamping)
    expect(controller.resizeNode(idea.id, 260, 96)).toBe(true);
    expect(controller.resizeNode(noteId, 999, 20)).toBe(true);

    const resized = controller.getSceneGraph();
    expect(resized.nodes.find((n) => n.id === idea.id)!.width).toBe(260);
    expect(resized.nodes.find((n) => n.id === idea.id)!.height).toBe(96);
    expect(resized.nodes.find((n) => n.id === noteId)!.width).toBe(380); // clamped max
    expect(resized.nodes.find((n) => n.id === noteId)!.height).toBe(84); // clamped min

    // Undo restores note back to default sticky note size
    expect(controller.undo()).toBe(true);
    const undone = controller.getSceneGraph();
    expect(undone.nodes.find((n) => n.id === noteId)!.width).toBe(138);
    expect(undone.nodes.find((n) => n.id === noteId)!.height).toBe(112);
  });
});
