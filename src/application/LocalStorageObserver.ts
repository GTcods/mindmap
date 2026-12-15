import type { MindMapDocument } from '../domain/MindMapDocument';
import type { LayoutKind, StyleKind } from '../domain/types';
import { JsonFormatAdapter } from '../patterns/adapter/JsonFormatAdapter';
import type { MindMapEvent } from '../patterns/observer/EventBus';

const DOC_STORAGE_KEY = 'mindmap_studio_document_v1';
const VIEW_STORAGE_KEY = 'mindmap_studio_view_v1';

export interface SavedViewSettings {
  layout: LayoutKind;
  style: StyleKind;
}

/**
 * OBSERVER PATTERN (Concrete Observer — Persistence)
 *
 * Subscribes to `MindMapEventBus` and automatically persists document edits
 * (via `JsonFormatAdapter`) and view preferences to `localStorage`.
 */
export class LocalStorageObserver {
  private readonly jsonAdapter = new JsonFormatAdapter();
  private readonly getDocument: () => MindMapDocument;

  constructor(getDocument: () => MindMapDocument) {
    this.getDocument = getDocument;
  }

  handleEvent = (event: MindMapEvent): void => {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      if (event.type === 'tree:changed') {
        window.localStorage.setItem(DOC_STORAGE_KEY, this.jsonAdapter.export(this.getDocument()));
      } else if (event.type === 'view:changed') {
        const settings: SavedViewSettings = { layout: event.layout, style: event.style };
        window.localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify(settings));
      }
    } catch {
      // Ignore storage quota / private mode failures cleanly
    }
  };

  loadDocument(): MindMapDocument | null {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    try {
      const raw = window.localStorage.getItem(DOC_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      return this.jsonAdapter.import(raw);
    } catch {
      return null;
    }
  }

  loadViewSettings(): SavedViewSettings | null {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    try {
      const raw = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<SavedViewSettings>;
      if (parsed.layout && parsed.style) {
        return { layout: parsed.layout, style: parsed.style };
      }
      return null;
    } catch {
      return null;
    }
  }

  clear(): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      window.localStorage.removeItem(DOC_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}
