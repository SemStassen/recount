import { Effect } from "effect";

/** Build inside a test layer; record execution, not construction, and return snapshots. */
export const createCallLog = <Call>() => {
  const calls: Array<Call> = [];

  return {
    calls: Effect.sync((): ReadonlyArray<Call> => [...calls]),
    observe: <A, E>(call: Call, operation: () => Effect.Effect<A, E>) =>
      Effect.suspend(() => {
        calls.push(call);

        return operation();
      }),
  };
};
