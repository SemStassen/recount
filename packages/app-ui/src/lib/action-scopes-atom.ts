import { Atom } from "effect/reactivity";

import type { BoundAction } from "./action.ts";

export interface ActionScope {
  readonly title: string;
  readonly actions: ReadonlyArray<BoundAction>;
}

/** The subjects on screen, newest last. The command menu lists their actions. */
export const actionScopesAtom = Atom.make<ReadonlyArray<ActionScope>>([]).pipe(
  Atom.keepAlive
);
