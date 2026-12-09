import { useAtomSet } from "@effect/atom-react";
import type { IconComponent } from "@recount/ui/icons";
import { Atom } from "effect/reactivity";
import { useEffect, useId, useMemo } from "react";

import type { ActionSectionId } from "./action-sections.ts";
import { bindAction } from "./action.ts";
import type { Action } from "./action.ts";

export interface ActionSubmenu {
  readonly kind: "submenu";
  readonly id: string;
  readonly title: string;
  readonly icon: IconComponent;
  readonly actions: ReadonlyArray<Action<undefined>>;
}

export type ActionSectionItem = Action<undefined> | ActionSubmenu;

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
      readonly items: ReadonlyArray<ActionSectionItem>;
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

    const previous = registrations[index];

    if (
      previous?.kind === "section" &&
      registration.kind === "section" &&
      previous.sectionId === registration.sectionId &&
      previous.items.length === registration.items.length &&
      previous.items.every(
        (item, position) => item === registration.items[position]
      )
    ) {
      return registrations;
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

export function useRegisterSectionItems(
  sectionId: ActionSectionId,
  items: ReadonlyArray<ActionSectionItem>
) {
  const id = useId();

  const registration = useMemo<ActionRegistration>(
    () => ({ kind: "section", id, sectionId, items }),
    [id, sectionId, items]
  );

  useActionRegistration(registration);
}
