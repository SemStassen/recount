import { Atom } from "effect/reactivity";

import type { Action } from "#lib/action.ts";

export interface ActionScope {
  readonly id: string;
  readonly title: string;
  readonly actions: ReadonlyArray<Action<undefined>>;
}

export const actionScopesAtom = Atom.make<ReadonlyArray<ActionScope>>([]).pipe(
  Atom.keepAlive
);
