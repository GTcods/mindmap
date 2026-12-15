import { UniqueIdGenerator, type IdGenerator } from '../../domain/IdGenerator';
import { MindMapDocument } from '../../domain/MindMapDocument';
import { IdeaNode } from '../composite/IdeaNode';
import type { MindMapComponent } from '../composite/MindMapComponent';
import { NodeFactoryRegistry } from '../factory/NodeFactory';
import type { MindMapFormatAdapter } from './FormatAdapter';

/**
 * ADAPTER PATTERN (Concrete Adapter — Mermaid Mindmap Syntax)
 *
 * Adapts the Composite tree to and from Mermaid's `mindmap` diagram syntax.
 */
export class MermaidMindmapAdapter implements MindMapFormatAdapter {
  readonly id = 'mermaid' as const;
  readonly label = 'Mermaid Mindmap';
  readonly extension = '.mmd';
  readonly mimeType = 'text/plain';
  private readonly idGenerator: IdGenerator;
  private readonly factory: NodeFactoryRegistry;

  constructor(idGenerator: IdGenerator = new UniqueIdGenerator()) {
    this.idGenerator = idGenerator;
    this.factory = new NodeFactoryRegistry(idGenerator);
  }

  export(document: MindMapDocument): string {
    const lines: string[] = ['mindmap', `  root((${this.sanitize(document.root.text)}))`];

    const walk = (node: MindMapComponent, depth: number): void => {
      for (const child of node.getChildren()) {
        const indent = '  '.repeat(depth + 1);
        const safeText = this.sanitize(child.text);
        if (child.kind === 'note') {
          lines.push(`${indent}[${safeText}]`);
        } else {
          lines.push(`${indent}${safeText}`);
        }
        walk(child, depth + 1);
      }
    };

    walk(document.root, 1);
    return lines.join('\n');
  }

  import(raw: string): MindMapDocument {
    const rawLines = raw
      .split(/\r?\n/)
      .map((line) => line.replace(/\t/g, '  '))
      .filter((line) => line.trim().length > 0 && !line.trim().startsWith('%%'));

    if (rawLines.length === 0) {
      throw new Error('Mermaid mindmap input is empty.');
    }

    let index = 0;
    if (rawLines[0].trim().toLowerCase() === 'mindmap') {
      index = 1;
    }

    if (index >= rawLines.length) {
      throw new Error('Mermaid mindmap requires at least a root node.');
    }

    const rootLine = rawLines[index];
    const rootIndent = rootLine.length - rootLine.trimStart().length;
    const rootText = this.unwrapMermaidNode(rootLine.trim()).text;
    const root = this.factory.create('idea', { text: rootText, depth: 0 }) as IdeaNode;
    const stack: Array<{ indent: number; node: IdeaNode }> = [{ indent: rootIndent, node: root }];

    for (let i = index + 1; i < rawLines.length; i += 1) {
      const line = rawLines[i];
      const indent = line.length - line.trimStart().length;
      const { text, isNote } = this.unwrapMermaidNode(line.trim());
      if (!text) {
        continue;
      }

      while (stack.length > 1 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }
      const parent = stack[stack.length - 1].node;
      const depth = parent.getDepth() + 1;

      if (isNote) {
        parent.addChild(this.factory.create('note', { text, depth }));
      } else {
        const idea = this.factory.create('idea', { text, depth }) as IdeaNode;
        parent.addChild(idea);
        stack.push({ indent, node: idea });
      }
    }

    return new MindMapDocument(this.idGenerator.nextId('doc'), rootText, root);
  }

  private sanitize(text: string): string {
    return text.replace(/[()[\]{}]/g, '').trim() || 'Node';
  }

  private unwrapMermaidNode(raw: string): { text: string; isNote: boolean } {
    const rootWrapped = /^root\(\((.+)\)\)$/.exec(raw);
    if (rootWrapped) {
      return { text: rootWrapped[1].trim(), isNote: false };
    }
    const noteWrapped = /^\[(.+)\]$/.exec(raw);
    if (noteWrapped) {
      return { text: noteWrapped[1].trim(), isNote: true };
    }
    const roundedWrapped = /^\((.+)\)$/.exec(raw);
    if (roundedWrapped) {
      return { text: roundedWrapped[1].trim(), isNote: false };
    }
    return { text: raw.trim(), isNote: false };
  }
}
