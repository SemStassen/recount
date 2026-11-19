import { useAtomSet } from "@effect/atom-react";
import { useEffect } from "react";

import { actionScopesAtom } from "#lib/action-scopes-atom.ts";
import type { ActionScope } from "#lib/action-scopes-atom.ts";
import { bindAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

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
