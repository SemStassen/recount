import type {
  ActiveWorkspaceMemberView,
  WorkspaceView,
} from "@recount/protocol/rpc";
import type { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { Effect } from "effect";

import type { ActionServices } from "#runtime/action-services.ts";

export interface ActionViewer {
  readonly self: ActiveWorkspaceMemberView;
  readonly workspace: WorkspaceView;
}

export type ActionRun = Effect.Effect<void, never, ActionServices>;

export type ActionId = `${Lowercase<string>}.${Lowercase<string>}`;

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
}

interface ActionDefinition<Subject> extends Omit<Action<Subject>, "run"> {
  readonly run: (
    subject: Subject,
    viewer: ActionViewer
  ) => Effect.fn.Return<void, never, ActionServices>;
}

export const defineAction = <Subject = undefined>(
  definition: ActionDefinition<Subject>
): Action<Subject> => ({
  ...definition,
  run: Effect.fnUntraced(definition.run),
});

export function bindAction<Subject>(
  action: Action<Subject>,
  subject: Subject
): Action<undefined> {
  return {
    ...action,
    isAvailable: (_, viewer) => action.isAvailable(subject, viewer),
    run: (_, viewer) => action.run(subject, viewer),
  };
}
