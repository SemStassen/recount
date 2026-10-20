/* oxlint-disable oxc/no-barrel-file -- The package entry point preserves namespaces. */

export * as Aggregate from "./aggregate.ts";

export * as Command from "./command.ts";

export type * as Event from "./event.ts";

export * as Projection from "./projection.ts";

export type * as Rejection from "./rejection.ts";

export type { Envelope, Metadata } from "./envelope.ts";

export { ConcurrencyConflictError, EventStore } from "./event-store.ts";

export type { ExecuteOptions, History, Receipt } from "./event-store.ts";
