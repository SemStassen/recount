import { useAtomSet } from "@effect/atom-react";
import { Atom } from "effect/reactivity";
import { useEffect } from "react";

import { bindAction } from "./action.ts";
import type { Action } from "./action.ts";

export interface PageActionGroup {
  readonly id: string;
  readonly title: string;
  readonly actions: ReadonlyArray<Action<undefined>>;
}

export const pageActionsAtom = Atom.make<ReadonlyArray<PageActionGroup>>(
  []
).pipe(Atom.keepAlive);

export function usePageActions<Subject>(
  id: string,
  title: string,
  actions: ReadonlyArray<Action<Subject>>,
  subject: Subject
) {
  const setPageActions = useAtomSet(pageActionsAtom);

  useEffect(() => {
    const group: PageActionGroup = {
      id,
      title,
      actions: actions.map((action) => bindAction(action, subject)),
    };

    setPageActions((groups) => [
      ...groups.filter((other) => other.id !== id),
      group,
    ]);

    return () => {
      setPageActions((groups) => groups.filter((other) => other !== group));
    };
  }, [setPageActions, id, title, actions, subject]);
}
