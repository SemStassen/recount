import type { Schema } from "effect";

/**
 * A typed reason a command was refused. Declare one as a `Schema.TaggedError`.
 * Nothing is recorded, and the caller receives it unchanged.
 */
export type Any = Schema.Codec<{ readonly _tag: string }, unknown>;
