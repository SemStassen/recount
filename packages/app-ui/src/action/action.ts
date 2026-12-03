import type { ActiveWorkspaceMemberView } from "@recount/protocol/rpc/workspace-member";
import type { IconComponent } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { Predicate } from "effect";
import type { Effect } from "effect";

import type { ConfirmationQuestion } from "#runtime/confirmation.ts";
import type { WorkspaceUiServices } from "#runtime/ui-services.ts";
import type { ToastedFailure } from "#runtime/with-exit-toast.ts";

type ActionRun = Effect.Effect<unknown, ToastedFailure, WorkspaceUiServices>;

type ActionId = Lowercase<string>;

interface ActionLabel {
  readonly short: string;
  readonly full: string;
}

export interface Action<Subject> {
  readonly id: ActionId;
  readonly label: (subject: Subject) => ActionLabel;
  readonly icon: IconComponent;
  readonly hotkey?: Hotkey;
  readonly isAvailable: (
    subject: Subject,
    selfWorkspaceMember: ActiveWorkspaceMemberView
  ) => boolean;
  readonly confirmation: (subject: Subject) => ConfirmationQuestion | null;
  readonly run: (subject: Subject) => ActionRun;
  readonly runKey: (subject: Subject) => string;
}

type RunKeyOption<Subject> = [Subject] extends [
  undefined | { readonly id: string },
]
  ? { readonly runKey?: (subject: Subject) => string }
  : { readonly runKey: (subject: Subject) => string };

type HotkeyOption<Subject> = [Subject] extends [undefined]
  ? { readonly hotkey?: Hotkey }
  : { readonly hotkey?: never };

type ActionDefinition<Subject> = Omit<
  Action<Subject>,
  "label" | "runKey" | "confirmation" | "hotkey"
> &
  RunKeyOption<Subject> &
  HotkeyOption<Subject> & {
    readonly label:
      | string
      | ActionLabel
      | ((subject: Subject) => ActionLabel | string);
    readonly confirmation?: (subject: Subject) => ConfirmationQuestion | null;
  };

export const defineAction = <Subject = undefined>(
  definition: ActionDefinition<Subject>
): Action<Subject> => {
  const { label, confirmation = () => null } = definition;

  return {
    ...definition,
    label: (subject) => {
      const resolved = Predicate.isFunction(label) ? label(subject) : label;

      return Predicate.isString(resolved)
        ? { short: resolved, full: resolved }
        : resolved;
    },
    confirmation,
    runKey: (subject) => {
      if (definition.runKey !== undefined) {
        return `${definition.id}:${definition.runKey(subject)}`;
      }

      if (
        Predicate.hasProperty(subject, "id") &&
        Predicate.isString(subject.id)
      ) {
        return `${definition.id}:${subject.id}`;
      }

      return definition.id;
    },
  };
};

export function bindAction<Subject>(
  action: Action<Subject>,
  subject: Subject
): Action<undefined> {
  return {
    ...action,
    label: () => action.label(subject),
    isAvailable: (_, selfWorkspaceMember) =>
      action.isAvailable(subject, selfWorkspaceMember),
    confirmation: () => action.confirmation(subject),
    run: () => action.run(subject),
    runKey: () => action.runKey(subject),
  };
}

export interface ActionListItem<Subject> {
  readonly key: string;
  readonly action: Action<Subject>;
}

// Position is the identity in a fixed list: one action can appear twice with one runKey, such as
// a role change bound once for each role.
export const toActionListItems = <Subject>(
  actions: ReadonlyArray<Action<Subject>>
): ReadonlyArray<ActionListItem<Subject>> =>
  actions.map((action, position) => ({
    key: `${action.id}:${position}`,
    action,
  }));
