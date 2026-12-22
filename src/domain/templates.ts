import { UniqueIdGenerator, type IdGenerator } from './IdGenerator';
import { MindMapDocument } from './MindMapDocument';
import { createNode } from './nodeOperations';
import type { NodeKind } from './types';
import { IdeaNode } from '../patterns/composite/IdeaNode';

export type TemplateId = 'starter' | 'patterns' | 'roadmap';

export interface NodeBlueprint {
  text: string;
  kind?: NodeKind;
  color?: string;
  children?: NodeBlueprint[];
}

export interface DocumentBlueprint {
  title: string;
  root: NodeBlueprint;
}

/**
 * Hydrates a declarative nested blueprint into a Composite `MindMapDocument`.
 */
export function buildDocumentFromBlueprint(
  blueprint: DocumentBlueprint,
  idGenerator: IdGenerator = new UniqueIdGenerator(),
): MindMapDocument {
  const hydrate = (spec: NodeBlueprint, depth: number): IdeaNode => {
    const node = createNode(
      'idea',
      {
        text: spec.text,
        depth,
        metadata: spec.color ? { color: spec.color } : undefined,
      },
      idGenerator,
    ) as IdeaNode;

    for (const childSpec of spec.children ?? []) {
      if (childSpec.kind === 'note') {
        node.addChild(
          createNode(
            'note',
            {
              text: childSpec.text,
              depth: depth + 1,
              metadata: childSpec.color ? { color: childSpec.color } : undefined,
            },
            idGenerator,
          ),
        );
      } else {
        node.addChild(hydrate(childSpec, depth + 1));
      }
    }
    return node;
  };

  const root = hydrate(blueprint.root, 0);
  return new MindMapDocument(idGenerator.nextId('doc'), blueprint.title, root);
}

const TEMPLATES: Record<TemplateId, DocumentBlueprint> = {
  starter: {
    title: 'MindMap Studio Overview',
    root: {
      text: 'Mind-Map Studio',
      color: '#4f46e5',
      children: [
        {
          text: 'Tree Structure',
          color: '#0ea5e9',
          children: [
            { text: 'Composite Idea Nodes', color: '#0ea5e9' },
            { text: 'Drag to Reparent', color: '#0ea5e9' },
            { text: 'Note leaves cannot have children', kind: 'note' },
          ],
        },
        {
          text: 'Undo / Redo History',
          color: '#10b981',
          children: [
            { text: 'Command Stack', color: '#10b981' },
            { text: 'Duplicate Subtrees', color: '#10b981' },
            { text: 'Shortcut: Cmd/Ctrl + Z & Cmd/Ctrl + D', kind: 'note' },
          ],
        },
        {
          text: 'Views & Export',
          color: '#f59e0b',
          children: [
            { text: '3 Layouts × 3 Styles', color: '#f59e0b' },
            { text: 'JSON / Markdown / Mermaid', color: '#f59e0b' },
          ],
        },
      ],
    },
  },
  patterns: {
    title: 'GoF Patterns in This App',
    root: {
      text: '5 Essential Patterns',
      color: '#4f46e5',
      children: [
        {
          text: 'Structural',
          color: '#10b981',
          children: [
            {
              text: 'Composite',
              color: '#10b981',
              children: [{ text: 'Uniform IdeaNode & NoteLeaf tree', kind: 'note' }],
            },
            {
              text: 'Bridge',
              color: '#10b981',
              children: [{ text: '3 Layouts decoupled from 3 RenderStyles', kind: 'note' }],
            },
            {
              text: 'Adapter',
              color: '#10b981',
              children: [{ text: 'JSON, Markdown & Mermaid I/O', kind: 'note' }],
            },
          ],
        },
        {
          text: 'Behavioral',
          color: '#ec4899',
          children: [
            {
              text: 'Command',
              color: '#ec4899',
              children: [{ text: 'Multi-step Undo / Redo history', kind: 'note' }],
            },
            {
              text: 'Observer',
              color: '#ec4899',
              children: [{ text: 'React UI sync & localStorage auto-save', kind: 'note' }],
            },
          ],
        },
      ],
    },
  },
  roadmap: {
    title: 'Product Launch Roadmap',
    root: {
      text: 'Q2 Launch Plan',
      color: '#4f46e5',
      children: [
        {
          text: 'Discovery',
          color: '#0ea5e9',
          children: [
            { text: 'User Interviews', color: '#0ea5e9' },
            { text: 'Architecture Spec', color: '#0ea5e9' },
            { text: 'Define domain invariants upfront', kind: 'note' },
          ],
        },
        {
          text: 'Engineering',
          color: '#10b981',
          children: [
            { text: 'Core Domain Model', color: '#10b981' },
            { text: 'Interactive Canvas', color: '#10b981' },
            { text: 'Automated Tests', color: '#10b981' },
          ],
        },
        {
          text: 'Release',
          color: '#f59e0b',
          children: [
            { text: 'Documentation', color: '#f59e0b' },
            { text: 'Demo Walkthrough', color: '#f59e0b' },
          ],
        },
      ],
    },
  },
};

export function createTemplateDocument(
  templateId: TemplateId,
  idGenerator?: IdGenerator,
): MindMapDocument {
  return buildDocumentFromBlueprint(TEMPLATES[templateId] ?? TEMPLATES.starter, idGenerator);
}
