import { userExecutionLayer } from "@recount/runtime-server/user-execution-layer";
import { Effect } from "effect";

export const withUserExecution = <A, E, R>(handler: Effect.Effect<A, E, R>) =>
  // Fresh memoization keeps services bound to the current request's user.
  Effect.provide(handler, userExecutionLayer, { local: true });
