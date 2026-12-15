import { UniqueIdGenerator, type IdGenerator } from '../../domain/IdGenerator';
import { MindMapDocument } from '../../domain/MindMapDocument';
import { IdeaNode } from '../composite/IdeaNode';
import type { MindMapComponent } from '../composite/MindMapComponent';
import { NodeFactoryRegistry } from '../factory/NodeFactory';
import type { MindMapFormatAdapter } from './FormatAdapter';

/**
 * ADAPTER PATTERN (Concrete Adapter — Markdown Outline)
 *
 * Adapts nested Markdown bullet outlines (`# Root`, `- Idea`, `  - [note] Leaf`)
 * to and from the Composite MindMapDocument tree.
 */
export class MarkdownOutlineAdapter implements MindMapFormatAdapter {
  readonly id = 'markdown' as const;
  readonly label = 'Markdown Outline';
  readonly extension = '.md';
  readonly mimeType = 'text/markdown';
  private readonly idGenerator: IdGenerator;
  private readonly factory: NodeFactoryRegistry;

  constructor(idGenerator: IdGenerator = new UniqueIdGenerator()) {
    this.idGenerator = idGenerator;
    this.factory = new NodeFactoryRegistry(idGenerator);
  }

  export(document: MindMapDocument): string {
    const lines: string[] = [`# ${document.root.text}`];
    const walk = (node: MindMapComponent, indentLevel: number): void => {
      for (const child of node.getChildren()) {
        const prefix = '  '.repeat(indentLevel);
        const tag = child.kind === 'note' ? '[note] ' : '';
        lines.push(`${prefix}- ${tag}${child.text}`);
        walk(child, indentLevel + 1);
      }
    };
    walk(document.root, 0);
    return lines.join('\n');
  }

  import(raw: string): MindMapDocument {
    const rawLines = raw
      .split(/\r?\n/)
      .map((line) => line.replace(/\t/g, '  '))
      .filter((line) => line.trim().length > 0);

    if (rawLines.length === 0) {
      throw new Error('Markdown input is empty.');
    }

    let startIndex = 0;
    let rootTitle = 'Imported Mind Map';
    const firstLine = rawLines[0].trim();

    if (firstLine.startsWith('#')) {
      rootTitle = firstLine.replace(/^#+\s*/, '').trim() || rootTitle;
      startIndex = 1;
    } else {
      rootTitle = firstLine.replace(/^[-*]\s+/, '').trim() || rootTitle;
      startIndex = 1;
    }

    const root = this.factory.create('idea', { text: rootTitle, depth: 0 }) as IdeaNode;
    const stack: Array<{ level: number; node: IdeaNode }> = [{ level: -1, node: root }];

    for (let i = startIndex; i < rawLines.length; i += 1) {
      const line = rawLines[i];
      const match = /^(\s*)(?:[-*+]\s+)?(.+)$/.exec(line);
      if (!match) {
        continue;
      }
      const indentSpaces = match[1].length;
      const level = Math.floor(indentSpaces / 2);
      const rawText = match[2].trim();
      const isNote = /^\[note\]\s*/i.test(rawText);
      const text = isNote ? rawText.replace(/^\[note\]\s*/i, '').trim() : rawText;

      if (!text) {
        continue;
      }

      while (stack.length > 1 && stack[stack.length - 1].level >= level) {
        stack.pop();
      }
      const parent = stack[stack.length - 1].node;
      const depth = parent.getDepth() + 1;

      if (isNote) {
        const note = this.factory.create('note', { text, depth });
        parent.addChild(note);
      } else {
        const idea = this.factory.create('idea', { text, depth }) as IdeaNode;
        parent.addChild(idea);
        stack.push({ level, node: idea });
      }
    }

    return new MindMapDocument(this.idGenerator.nextId('doc'), rootTitle, root);
  }
}
