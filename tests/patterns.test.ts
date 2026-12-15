import { describe, expect, it } from 'vitest';
import { MindMapController } from '../src/application/MindMapController';
import { SequentialIdGenerator } from '../src/domain/IdGenerator';
import { JsonFormatAdapter } from '../src/patterns/adapter/JsonFormatAdapter';
import { MarkdownOutlineAdapter } from '../src/patterns/adapter/MarkdownOutlineAdapter';
import { MermaidMindmapAdapter } from '../src/patterns/adapter/MermaidMindmapAdapter';
import { createLayoutEngine } from '../src/patterns/bridge/LayoutEngine';
import { MindMapBuilder } from '../src/patterns/builder/MindMapBuilder';
import { MindMapDirector } from '../src/patterns/builder/MindMapDirector';
import { createDefaultValidationChain } from '../src/patterns/chain/ValidationChain';
import { IdeaNode } from '../src/patterns/composite/IdeaNode';
import { NoteLeaf } from '../src/patterns/composite/NoteLeaf';
import { NodeFactoryRegistry } from '../src/patterns/factory/NodeFactory';
import type { MindMapEvent } from '../src/patterns/observer/EventBus';

describe('Mind-Map Design Patterns Suite', () => {
  it('Composite + Factory Method: builds uniform tree of IdeaNodes and terminal NoteLeaves', () => {
    const factory = new NodeFactoryRegistry(new SequentialIdGenerator());
    const root = factory.create('idea', { text: 'Root', depth: 0 }) as IdeaNode;
    const branch = factory.create('idea', { text: 'Branch A', depth: 1 }) as IdeaNode;
    const leaf = factory.create('note', { text: 'Reference link', depth: 2 });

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

  it('Prototype: deep-clones an entire subtree with distinct freshly minted IDs', () => {
    const idGen = new SequentialIdGenerator();
    const doc = new MindMapBuilder(idGen)
      .root('Central')
      .addIdea('Alpha')
      .enter()
      .addIdea('Child 1')
      .addNote('Leaf 1')
      .up()
      .build();

    const alpha = doc.root.getChildren()[0] as IdeaNode;
    const cloned = alpha.clone({ idGenerator: idGen, labelSuffix: ' (Copy)' });

    expect(cloned.text).toBe('Alpha (Copy)');
    expect(cloned.id).not.toBe(alpha.id);
    expect(cloned.getSubtreeSize()).toBe(alpha.getSubtreeSize());

    const originalIds = new Set(alpha.collectSubtreeIds());
    const clonedIds = cloned.collectSubtreeIds();
    for (const cid of clonedIds) {
      expect(originalIds.has(cid)).toBe(false);
    }

    // Mutating clone must not affect original
    cloned.getChildren()[0].text = 'Mutated';
    expect(alpha.getChildren()[0].text).toBe('Child 1');
  });

  it('Builder + Director: constructs structured templates cleanly', () => {
    const director = new MindMapDirector(new SequentialIdGenerator());
    const patternsMap = director.createDesignPatternsMap();
    const stats = patternsMap.getStats();

    expect(patternsMap.root.text).toBe('Design Patterns');
    expect(patternsMap.root.getChildren().map((c) => c.text)).toEqual([
      'Creational',
      'Structural',
      'Behavioral',
    ]);
    expect(stats.noteCount).toBe(9);
    expect(stats.maxDepth).toBe(3);
  });

  it('Chain of Responsibility: blocks root deletion, leaf children, cycles, and empty labels', () => {
    const doc = new MindMapBuilder(new SequentialIdGenerator())
      .root('Root')
      .addIdea('Parent')
      .enter()
      .addIdea('Child')
      .addNote('Terminal Note')
      .up()
      .build();

    const parent = doc.root.getChildren()[0];
    const child = parent.getChildren()[0];
    const note = parent.getChildren()[1];
    const chain = createDefaultValidationChain();

    const delRoot = chain.validate({ action: 'delete', document: doc, nodeId: doc.root.id });
    expect(delRoot.valid).toBe(false);
    expect(delRoot.failedValidator).toBe('RootProtectionValidator');

    const addUnderLeaf = chain.validate({
      action: 'add',
      document: doc,
      parentId: note.id,
      kind: 'idea',
      text: 'Illegal',
    });
    expect(addUnderLeaf.valid).toBe(false);
    expect(addUnderLeaf.failedValidator).toBe('LeafParentValidator');

    const cycleMove = chain.validate({
      action: 'move',
      document: doc,
      nodeId: parent.id,
      newParentId: child.id,
    });
    expect(cycleMove.valid).toBe(false);
    expect(cycleMove.failedValidator).toBe('CyclePreventionValidator');

    const emptyEdit = chain.validate({
      action: 'edit',
      document: doc,
      nodeId: child.id,
      text: '   ',
    });
    expect(emptyEdit.valid).toBe(false);
    expect(emptyEdit.failedValidator).toBe('NonEmptyTextValidator');
  });

  it('Command + Observer: supports add, edit, move, duplicate, delete with full undo/redo and events', () => {
    const idGen = new SequentialIdGenerator();
    const doc = new MindMapBuilder(idGen)
      .root('Root')
      .addIdea('A')
      .addIdea('B')
      .build();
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
    const doc = new MindMapDirector(new SequentialIdGenerator()).createStarterMap();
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
    const original = new MindMapBuilder(new SequentialIdGenerator())
      .withTitle('Study Plan')
      .root('Algorithms')
      .addIdea('Trees')
      .enter()
      .addIdea('AVL')
      .addNote('Self-balancing BST')
      .up()
      .addIdea('Graphs')
      .build();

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
});
