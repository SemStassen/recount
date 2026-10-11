import { Context, Effect } from "effect";

import { generateUUID } from "./utils.ts";

/** UUIDv7 generation with a live default and scoped overrides for deterministic execution. */
export const UuidGenerator = Context.Reference<{
  readonly next: Effect.Effect<string>;
}>("@recount/kernel/UuidGenerator", {
  defaultValue: () => ({ next: Effect.sync(() => generateUUID()) }),
});
