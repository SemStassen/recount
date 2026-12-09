import { useAtomSet } from "@effect/atom-react";
import { Atom } from "effect/reactivity";
import { useEffect, useMemo } from "react";

import type { ActionSectionId } from "./action-sections.ts";
import { bindAction } from "./action.ts";
import type { Action } from "./action.ts";

export interface ActionSubmenu {
  readonly id: string;
  readonly title: string;
  readonly icon: Action<undefined>["icon"];
  readonly actions: ReadonlyArray<Action<undefined>>;
}

export type ActionRegistration =
  | {
      readonly kind: "record";
      readonly id: string;
      readonly title: string;
      readonly actions: ReadonlyArray<Action<undefined>>;
    }
  | {
      readonly kind: "section";
      readonly id: string;
      readonly sectionId: ActionSectionId;
      readonly action: Action<undefined>;
    }
  | {
      readonly kind: "submenu";
      readonly id: string;
      readonly sectionId: ActionSectionId;
      readonly submenu: ActionSubmenu;
    };

export const registeredActionsAtom = Atom.make<
  ReadonlyArray<ActionRegistration>
>([]).pipe(Atom.keepAlive);

const upsertRegistration =
  (registration: ActionRegistration) =>
  (registrations: ReadonlyArray<ActionRegistration>) => {
    const index = registrations.findIndex(
      (other) => other.id === registration.id
    );

    if (index === -1) {
      return [...registrations, registration];
    }

    return registrations.with(index, registration);
  };

function useActionRegistration(registration: ActionRegistration) {
  const setRegisteredActions = useAtomSet(registeredActionsAtom);

  useEffect(() => {
    setRegisteredActions(upsertRegistration(registration));
  }, [setRegisteredActions, registration]);

  useEffect(
    () => () => {
      setRegisteredActions((registrations) =>
        registrations.filter((other) => other.id !== registration.id)
      );
    },
    [setRegisteredActions, registration.id]
  );
}

export interface UseRegisterRecordActionsOptions<Subject> {
  readonly id: string;
  readonly title: string;
  readonly actions: ReadonlyArray<Action<Subject>>;
  readonly subject: Subject;
}

export function useRegisterRecordActions<Subject>({
  id,
  title,
  actions,
  subject,
}: UseRegisterRecordActionsOptions<Subject>) {
  const registration = useMemo<ActionRegistration>(
    () => ({
      kind: "record",
      id,
      title,
      actions: actions.map((action) => bindAction(action, subject)),
    }),
    [id, title, actions, subject]
  );

  useActionRegistration(registration);
}

export function useRegisterSectionActions(
  sectionId: ActionSectionId,
  actions: ReadonlyArray<Action<undefined>>
) {
  const setRegisteredActions = useAtomSet(registeredActionsAtom);

  const registrations = useMemo<ReadonlyArray<ActionRegistration>>(
    () =>
      actions.map((action) => ({
        kind: "section",
        id: action.runKey(undefined),
        sectionId,
        action,
      })),
    [sectionId, actions]
  );

  useEffect(() => {
    setRegisteredActions((current) => {
      let result = current;

      for (const registration of registrations) {
        result = upsertRegistration(registration)(result);
      }

      return result;
    });

    return () => {
      setRegisteredActions((current) =>
        current.filter(
          (registration) =>
            !registrations.some((other) => other.id === registration.id)
        )
      );
    };
  }, [setRegisteredActions, registrations]);
}

export function useRegisterSectionAction(
  sectionId: ActionSectionId,
  action: Action<undefined>
) {
  const registration = useMemo<ActionRegistration>(
    () => ({
      kind: "section",
      id: action.id,
      sectionId,
      action,
    }),
    [sectionId, action]
  );

  useActionRegistration(registration);
}

export function useRegisterActionSubmenu(
  sectionId: ActionSectionId,
  submenu: ActionSubmenu
) {
  const registration = useMemo<ActionRegistration>(
    () => ({ kind: "submenu", id: submenu.id, sectionId, submenu }),
    [sectionId, submenu]
  );

  useActionRegistration(registration);
}
