import type {
  ActiveWorkspaceMemberView,
  WorkspaceView,
} from "@recount/protocol/rpc";
import type { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { Effect, Predicate } from "effect";

import type { ActionServices } from "#runtime/action-services.ts";

export interface ActionViewer {
  readonly self: ActiveWorkspaceMemberView;
  readonly workspace: WorkspaceView;
}

export type ActionRun = Effect.Effect<void, never, ActionServices>;

type ActionId = `${Lowercase<string>}.${Lowercase<string>}`;

interface ActionLabel {
  readonly short: string;
  readonly full: string;
}

export interface Action<Subject> {
  readonly id: ActionId;
  readonly label: ActionLabel;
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

type ActionDefinition<Subject> = Omit<Action<Subject>, "run" | "runKey"> & {
  readonly run: (
    subject: Subject,
    viewer: ActionViewer
  ) => Effect.fn.Return<void, never, ActionServices>;
} & RunKeyOption<Subject>;

const hasId = (subject: unknown): subject is { readonly id: string } =>
  Predicate.hasProperty(subject, "id") && Predicate.isString(subject.id);

export const defineAction = <Subject = undefined>(
  definition: ActionDefinition<Subject>
): Action<Subject> => {
  const customRunKey = definition.runKey;

  return {
    ...definition,
    run: Effect.fnUntraced(definition.run),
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
    isAvailable: (_, viewer) => action.isAvailable(subject, viewer),
    run: (_, viewer) => action.run(subject, viewer),
    runKey: () => action.runKey(subject),
  };
}
