import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import type { ActiveWorkspaceMemberView } from "@recount/protocol/rpc/workspace-member";
import type { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { Predicate } from "effect";
import type { Effect } from "effect";

import type { ActionServices } from "#runtime/action-services.ts";

export interface ActionViewer {
  readonly self: ActiveWorkspaceMemberView;
  readonly workspace: WorkspaceView;
}

type ActionRun = Effect.Effect<void, never, ActionServices>;

type ActionId = `${Lowercase<string>}.${Lowercase<string>}`;

interface ActionLabel {
  readonly short: string;
  readonly full: string;
}

export interface Action<Subject> {
  readonly id: ActionId;
  readonly label: (subject: Subject) => ActionLabel;
  readonly icon: (typeof Icons)[keyof typeof Icons];
  readonly hotkey?: Hotkey;
  readonly isAvailable: (subject: Subject, viewer: ActionViewer) => boolean;
  readonly run: (subject: Subject, viewer: ActionViewer) => ActionRun;
  readonly runKey: (subject: Subject) => string;
}

type RunKeyOption<Subject> = [Subject] extends [
  undefined | { readonly id: string },
]
  ? { readonly runKey?: (subject: Subject) => string }
  : { readonly runKey: (subject: Subject) => string };

type ActionDefinition<Subject> = Omit<Action<Subject>, "label" | "runKey"> &
  RunKeyOption<Subject> & {
    readonly label: ActionLabel | ((subject: Subject) => ActionLabel);
  };

const hasId = (subject: unknown): subject is { readonly id: string } =>
  Predicate.hasProperty(subject, "id") && Predicate.isString(subject.id);

export const defineAction = <Subject = undefined>(
  definition: ActionDefinition<Subject>
): Action<Subject> => {
  const customRunKey = definition.runKey;
  const { label } = definition;

  return {
    ...definition,
    label: (subject) => {
      if (Predicate.isFunction(label)) {
        return label(subject);
      }

      return label;
    },
    runKey: (subject) => {
      if (customRunKey !== undefined) {
        return `${definition.id}:${customRunKey(subject)}`;
      }

      if (hasId(subject)) {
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
    isAvailable: (_, viewer) => action.isAvailable(subject, viewer),
    run: (_, viewer) => action.run(subject, viewer),
    runKey: () => action.runKey(subject),
  };
}
