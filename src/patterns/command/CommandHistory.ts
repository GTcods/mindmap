import type { MindMapCommand } from './MindMapCommand';

export interface HistoryEntry {
  description: string;
  timestamp: string;
  state: 'executed' | 'undone';
}

/**
 * COMMAND PATTERN (Invoker)
 *
 * Manages bounded undo and redo stacks. Executing any new command clears the
 * redo stack to preserve linear history semantics.
 */
export class CommandHistory {
  private undoStack: MindMapCommand[] = [];
  private redoStack: MindMapCommand[] = [];
  private readonly maxSize: number;

  constructor(maxSize = 100) {
    this.maxSize = maxSize;
  }

  execute(command: MindMapCommand): void {
    command.execute();
    this.undoStack.push(command);
    if (this.undoStack.length > this.maxSize) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  undo(): MindMapCommand | null {
    const command = this.undoStack.pop();
    if (!command) {
      return null;
    }
    command.undo();
    this.redoStack.push(command);
    return command;
  }

  redo(): MindMapCommand | null {
    const command = this.redoStack.pop();
    if (!command) {
      return null;
    }
    command.execute();
    this.undoStack.push(command);
    return command;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  getEntries(): HistoryEntry[] {
    const executed: HistoryEntry[] = this.undoStack.map((cmd) => ({
      description: cmd.description,
      timestamp: cmd.timestamp,
      state: 'executed',
    }));
    const undone: HistoryEntry[] = [...this.redoStack].reverse().map((cmd) => ({
      description: cmd.description,
      timestamp: cmd.timestamp,
      state: 'undone',
    }));
    return [...executed, ...undone];
  }
}
