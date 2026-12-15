import type { LayoutKind, NodeId, StyleKind } from '../../domain/types';

/**
 * OBSERVER PATTERN
 *
 * Typed publish/subscribe EventBus decoupling the mind-map domain controller
 * from independent observers (React view layer, localStorage auto-saver,
 * validation toast notifications, and activity logs).
 */
export type MindMapEvent =
  | { type: 'tree:changed'; reason: string }
  | { type: 'selection:changed'; selectedId: NodeId | null }
  | { type: 'history:changed'; canUndo: boolean; canRedo: boolean }
  | { type: 'view:changed'; layout: LayoutKind; style: StyleKind }
  | { type: 'validation:failed'; message: string; validator: string };

export type EventObserver = (event: MindMapEvent) => void;

export interface EventSubject {
  subscribe(observer: EventObserver): () => void;
  unsubscribe(observer: EventObserver): void;
  notify(event: MindMapEvent): void;
}

export class MindMapEventBus implements EventSubject {
  private readonly observers = new Set<EventObserver>();

  subscribe(observer: EventObserver): () => void {
    this.observers.add(observer);
    return () => this.unsubscribe(observer);
  }

  unsubscribe(observer: EventObserver): void {
    this.observers.delete(observer);
  }

  notify(event: MindMapEvent): void {
    for (const observer of this.observers) {
      observer(event);
    }
  }

  getObserverCount(): number {
    return this.observers.size;
  }
}
