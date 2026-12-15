/**
 * COMMAND PATTERN (Command Interface)
 *
 * Encapsulates a single reversible mind-map mutation so the invoker
 * (`CommandHistory`) can execute, undo, redo, and display human-readable
 * history entries without coupling to mutation internals.
 */
export interface MindMapCommand {
  readonly description: string;
  readonly timestamp: string;
  execute(): void;
  undo(): void;
}
