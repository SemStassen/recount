import { Context } from "effect";
import type { Effect } from "effect";

export interface HistoryEntry {
  /** The kind of entity that changed, such as `"TimeEntry"`. */
  readonly entityType: string;
  readonly entityId: string;
  /** What changed, already encoded as JSON by the domain that owns it. */
  readonly change: unknown;
}

interface HistoryRepositoryShape {
  readonly append: (entry: HistoryEntry) => Effect.Effect<void>;
}

/**
 * Appends to the history of an entity whose domain keeps one, for audits and
 * "what changed" views. Implementations record who made the change and when,
 * inside the caller's Transaction, so a change and its history commit together.
 */
export class HistoryRepository extends Context.Service<
  HistoryRepository,
  HistoryRepositoryShape
>()("@recount/kernel/HistoryRepository") {}
