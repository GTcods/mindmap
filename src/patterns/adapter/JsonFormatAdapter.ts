import { UniqueIdGenerator, type IdGenerator } from '../../domain/IdGenerator';
import { MindMapDocument } from '../../domain/MindMapDocument';
import type { SerializedDocument, SerializedNode } from '../../domain/types';
import { IdeaNode } from '../composite/IdeaNode';
import type { MindMapComponent } from '../composite/MindMapComponent';
import { NoteLeaf } from '../composite/NoteLeaf';
import type { MindMapFormatAdapter } from './FormatAdapter';

/**
 * ADAPTER PATTERN (Concrete Adapter — JSON)
 */
export class JsonFormatAdapter implements MindMapFormatAdapter {
  readonly id = 'json' as const;
  readonly label = 'JSON';
  readonly extension = '.json';
  readonly mimeType = 'application/json';
  private readonly idGenerator: IdGenerator;

  constructor(idGenerator: IdGenerator = new UniqueIdGenerator()) {
    this.idGenerator = idGenerator;
  }

  export(document: MindMapDocument): string {
    return JSON.stringify(document.toSerialized(), null, 2);
  }

  import(raw: string): MindMapDocument {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('Invalid JSON syntax.');
    }

    if (!parsed || typeof parsed !== 'object' || !('root' in parsed)) {
      throw new Error('JSON must contain a top-level "root" object.');
    }

    const docData = parsed as Partial<SerializedDocument>;
    if (!docData.root || typeof docData.root !== 'object') {
      throw new Error('Invalid "root" node in JSON.');
    }

    const rootNode = this.hydrateNode(docData.root, true);
    if (!(rootNode instanceof IdeaNode)) {
      throw new Error('Root node must be an IdeaNode.');
    }

    const id = typeof docData.id === 'string' && docData.id.trim()
      ? docData.id
      : this.idGenerator.nextId('doc');
    const title = typeof docData.title === 'string' && docData.title.trim()
      ? docData.title
      : rootNode.text;

    return new MindMapDocument(id, title, rootNode);
  }

  private hydrateNode(data: Partial<SerializedNode>, forceIdea = false): MindMapComponent {
    const text = typeof data.text === 'string' && data.text.trim() ? data.text.trim() : 'Untitled';
    const kind = forceIdea ? 'idea' : data.kind === 'note' ? 'note' : 'idea';
    const id =
      typeof data.id === 'string' && data.id.trim()
        ? data.id
        : this.idGenerator.nextId(kind);
    const metadata = data.metadata && typeof data.metadata === 'object' ? data.metadata : undefined;

    if (kind === 'note') {
      return new NoteLeaf(id, text, metadata);
    }

    const idea = new IdeaNode(id, text, metadata);
    if (Array.isArray(data.children)) {
      for (const childData of data.children) {
        if (childData && typeof childData === 'object') {
          idea.addChild(this.hydrateNode(childData));
        }
      }
    }
    return idea;
  }
}
