import { useAtomSet } from "@effect/atom-react";
import { Atom } from "effect/reactivity";
import { useEffect, useMemo } from "react";

import type { ActionSectionId } from "./action-sections.ts";
import { bindAction } from "./action.ts";
import type { Action } from "./action.ts";

export type OnScreenActions =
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
    };

export const onScreenActionsAtom = Atom.make<ReadonlyArray<OnScreenActions>>(
  []
).pipe(Atom.keepAlive);

const upsertRegistration =
  (registration: OnScreenActions) =>
  (registrations: ReadonlyArray<OnScreenActions>) => {
    const index = registrations.findIndex(
      (other) => other.id === registration.id
    );

    if (index === -1) {
      return [...registrations, registration];
    }

    return registrations.with(index, registration);
  };

function useOnScreenRegistration(registration: OnScreenActions) {
  const setOnScreenActions = useAtomSet(onScreenActionsAtom);

  useEffect(() => {
    setOnScreenActions(upsertRegistration(registration));
  }, [setOnScreenActions, registration]);

  useEffect(
    () => () => {
      setOnScreenActions((registrations) =>
        registrations.filter((other) => other.id !== registration.id)
      );
    },
    [setOnScreenActions, registration.id]
  );
}

export interface UseOnScreenRecordActionsOptions<Subject> {
  readonly id: string;
  readonly title: string;
  readonly actions: ReadonlyArray<Action<Subject>>;
  readonly subject: Subject;
}

export function useOnScreenRecordActions<Subject>({
  id,
  title,
  actions,
  subject,
}: UseOnScreenRecordActionsOptions<Subject>) {
  const registration = useMemo<OnScreenActions>(
    () => ({
      kind: "record",
      id,
      title,
      actions: actions.map((action) => bindAction(action, subject)),
    }),
    [id, title, actions, subject]
  );

  useOnScreenRegistration(registration);
}

export function useOnScreenSectionAction(
  sectionId: ActionSectionId,
  action: Action<undefined>
) {
  const registration = useMemo<OnScreenActions>(
    () => ({
      kind: "section",
      id: action.id,
      sectionId,
      action,
    }),
    [sectionId, action]
  );

  useOnScreenRegistration(registration);
}
