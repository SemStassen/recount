import { Atom } from "effect/reactivity";

import type { BoundAction } from "#lib/action.ts";

export interface ActionScope {
  readonly title: string;
  readonly actions: ReadonlyArray<BoundAction>;
}

export const actionScopesAtom = Atom.make<ReadonlyArray<ActionScope>>([]).pipe(
  Atom.keepAlive
);
