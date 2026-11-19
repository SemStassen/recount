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

export interface BoundAction {
  readonly id: ActionId;
  readonly label: string;
  readonly commandLabel: string | undefined;
  readonly icon: Action<never>["icon"];
  readonly hotkey: Hotkey | undefined;
  readonly isAvailable: (viewer: ActionViewer) => boolean;
  readonly run: (viewer: ActionViewer) => ActionRun;
}

export function bindAction<Subject>(
  action: Action<Subject>,
  subject: Subject
): BoundAction {
  return {
    id: action.id,
    label: action.label,
    commandLabel: action.commandLabel,
    icon: action.icon,
    hotkey: action.hotkey,
    isAvailable: (viewer) => action.isAvailable(subject, viewer),
    run: (viewer) => action.run(subject, viewer),
  };
}
