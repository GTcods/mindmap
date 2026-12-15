import type { IdGenerator } from '../../domain/IdGenerator';
import type { MindMapDocument } from '../../domain/MindMapDocument';
import { JsonFormatAdapter } from './JsonFormatAdapter';
import { MarkdownOutlineAdapter } from './MarkdownOutlineAdapter';
import { MermaidMindmapAdapter } from './MermaidMindmapAdapter';

export type FormatId = 'json' | 'markdown' | 'mermaid';

/**
 * ADAPTER PATTERN (Target Interface)
 *
 * Translates between the internal Composite `MindMapDocument` tree and
 * incompatible external serialization formats (JSON, Markdown outlines, Mermaid).
 */
export interface MindMapFormatAdapter {
  readonly id: FormatId;
  readonly label: string;
  readonly extension: string;
  readonly mimeType: string;
  export(document: MindMapDocument): string;
  import(raw: string): MindMapDocument;
}

export class FormatAdapterRegistry {
  private readonly adapters: Record<FormatId, MindMapFormatAdapter>;

  constructor(idGenerator?: IdGenerator) {
    this.adapters = {
      json: new JsonFormatAdapter(idGenerator),
      markdown: new MarkdownOutlineAdapter(idGenerator),
      mermaid: new MermaidMindmapAdapter(idGenerator),
    };
  }

  get(format: FormatId): MindMapFormatAdapter {
    return this.adapters[format];
  }

  list(): MindMapFormatAdapter[] {
    return Object.values(this.adapters);
  }
}
