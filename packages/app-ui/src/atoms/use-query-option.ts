import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import type { Atom } from "effect/reactivity";

export function useQueryOption<A, E>(
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>
) {
  return useAtomValue(atom, AsyncResult.value);
}
