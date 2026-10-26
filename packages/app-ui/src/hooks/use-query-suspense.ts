import { useAtomSuspense } from "@effect/atom-react";
import { Cause, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Atom } from "effect/reactivity";

/**
 * Reads a query with Suspense. A failed refresh keeps the last value. Only a failed first read
 * throws to the error boundary.
 */
export function useQuerySuspense<A, E>(
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>
): A {
  const result = useAtomSuspense(atom, { includeFailure: true });

  if (AsyncResult.isSuccess(result)) {
    return result.value;
  }

  return Option.getOrThrowWith(AsyncResult.value(result), () =>
    Cause.squash(result.cause)
  );
}
