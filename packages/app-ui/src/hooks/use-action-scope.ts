import { useAtomSet } from "@effect/atom-react";
import { Atom } from "effect/reactivity";
import { useEffect } from "react";

import { bindAction } from "#lib/action.ts";
import type { Action, BoundAction } from "#lib/action.ts";

export interface ActionScope {
  readonly title: string;
  readonly actions: ReadonlyArray<BoundAction>;
}

/** The subjects on screen, newest last. The command menu lists their actions. */
export const actionScopesAtom = Atom.make<ReadonlyArray<ActionScope>>([]).pipe(
  Atom.keepAlive
);

/**
 * Puts the actions of the subject on screen in the command menu, and makes their shortcuts work,
 * while the caller is mounted. Pass module-level actions and an entity, so the scope changes only
 * when the entity does.
 */
export function useActionScope<Subject>(
  title: string,
  actions: ReadonlyArray<Action<Subject>>,
  subject: Subject
) {
  const setScopes = useAtomSet(actionScopesAtom);

  useEffect(() => {
    const scope: ActionScope = {
      title,
      actions: actions.map((action) => bindAction(action, subject)),
    };

    setScopes((scopes) => [...scopes, scope]);

    return () => {
      setScopes((scopes) => scopes.filter((other) => other !== scope));
    };
  }, [setScopes, title, actions, subject]);
}
