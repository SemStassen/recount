import { useAtomSet } from "@effect/atom-react";
import { useEffect } from "react";

import { actionScopesAtom } from "#atoms/action-scope.ts";
import type { ActionScope } from "#atoms/action-scope.ts";
import { bindAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

export function useActionScope<Subject>(
  id: string,
  title: string,
  actions: ReadonlyArray<Action<Subject>>,
  subject: Subject
) {
  const setScopes = useAtomSet(actionScopesAtom);

  useEffect(() => {
    const scope: ActionScope = {
      id,
      title,
      actions: actions.map((action) => bindAction(action, subject)),
    };

    setScopes((scopes) => [
      ...scopes.filter((other) => other.id !== id),
      scope,
    ]);

    return () => {
      setScopes((scopes) => scopes.filter((other) => other !== scope));
    };
  }, [setScopes, id, title, actions, subject]);
}
