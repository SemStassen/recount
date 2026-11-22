import type { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import type { Effect } from "effect";

import type { ActiveWorkspaceMemberView } from "#atoms/workspace-member.ts";
import type { WorkspaceView } from "#atoms/workspace.ts";
import type { ActionServices } from "#runtime/action-services.ts";

export interface ActionViewer {
  readonly self: ActiveWorkspaceMemberView;
  readonly workspace: WorkspaceView;
}

export type ActionRun = Effect.Effect<unknown, never, ActionServices>;

export type ActionId = `${Lowercase<string>}.${Lowercase<string>}`;

export interface Action<Subject> {
  readonly id: ActionId;
  readonly label: string;
  readonly commandLabel?: string;
  readonly icon: (typeof Icons)[keyof typeof Icons];
  readonly hotkey?: Hotkey;
  readonly isAvailable: (subject: Subject, viewer: ActionViewer) => boolean;
  readonly run: (subject: Subject, viewer: ActionViewer) => ActionRun;
}

export const defineAction = <Subject = undefined>(action: Action<Subject>) =>
  action;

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
