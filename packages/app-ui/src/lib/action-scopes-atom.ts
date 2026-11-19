import { Atom } from "effect/reactivity";

import type { Action } from "./action.ts";

export interface ActionScope {
  readonly title: string;
  readonly actions: ReadonlyArray<Action<undefined>>;
}

export const actionScopesAtom = Atom.make<ReadonlyArray<ActionScope>>([]).pipe(
  Atom.keepAlive
);
