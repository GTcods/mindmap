export interface IdGenerator {
  nextId(prefix?: string): string;
}

export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  constructor(startAt = 0) {
    this.counter = startAt;
  }

  nextId(prefix = 'node'): string {
    this.counter += 1;
    return `${prefix}-${this.counter}`;
  }
}

export class UniqueIdGenerator implements IdGenerator {
  private counter = 0;

  nextId(prefix = 'node'): string {
    this.counter += 1;
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
      const short = globalThis.crypto.randomUUID().slice(0, 8);
      return `${prefix}-${short}`;
    }
    return `${prefix}-${Date.now().toString(36)}-${this.counter}`;
  }
}
