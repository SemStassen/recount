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

export interface UsePageActionsOptions<Subject> {
  readonly id: string;
  readonly title: string;
  readonly actions: ReadonlyArray<Action<Subject>>;
  readonly subject: Subject;
}

export function usePageActions<Subject>({
  id,
  title,
  actions,
  subject,
}: UsePageActionsOptions<Subject>) {
  const setPageActions = useAtomSet(pageActionsAtom);

  useEffect(() => {
    const group: PageActionGroup = {
      id,
      title,
      actions: actions.map((action) => bindAction(action, subject)),
    };

    setPageActions((groups) => {
      const index = groups.findIndex((other) => other.id === id);

      if (index === -1) {
        return [...groups, group];
      }

      return groups.with(index, group);
    });
  }, [setPageActions, id, title, actions, subject]);

  useEffect(
    () => () => {
      setPageActions((groups) => groups.filter((other) => other.id !== id));
    },
    [setPageActions, id]
  );
}
