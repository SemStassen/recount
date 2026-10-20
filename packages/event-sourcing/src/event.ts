import type { Schema } from "effect";

/**
 * A fact, named in the past tense. Declare one as a `Schema.TaggedClass`; its
 * encoded form must be JSON, because it is stored forever.
 */
export type Any = Schema.Codec<{ readonly _tag: string }, unknown>;
