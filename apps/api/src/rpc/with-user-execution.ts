import { userExecutionLayer } from "@recount/runtime-server/user-execution-layer";
import { Effect } from "effect";

/** Binds user services per invocation without requiring Workspace membership. */
export const withUserExecution =
  <Payload, A, E, R>(handler: (payload: Payload) => Effect.Effect<A, E, R>) =>
  (payload: Payload) =>
    handler(payload).pipe(
      // Fresh memoization keeps services bound to the current request's user.
      Effect.provide(userExecutionLayer, { local: true })
    );
