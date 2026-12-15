import type { IdGenerator } from '../../domain/IdGenerator';

/**
 * PROTOTYPE PATTERN
 *
 * Declares a uniform cloning contract so individual nodes or entire subtrees
 * can be deep-copied (e.g., "Duplicate Branch") without callers needing to know
 * concrete node subclasses or manually reconstruct hierarchies.
 */
export interface CloneOptions {
  idGenerator?: IdGenerator;
  labelSuffix?: string;
}

export interface Prototype<T> {
  clone(options?: CloneOptions): T;
}
