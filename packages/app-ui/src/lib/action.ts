import type { WorkspaceId } from "@recount/kernel";
import type { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import type { UseNavigateResult } from "@tanstack/react-router";
import type { Exit } from "effect";
import type { Atom } from "effect/reactivity";

import type { ActiveWorkspaceMemberView } from "#atoms/workspace-member.ts";
import type { WorkspaceView } from "#atoms/workspace.ts";
import type { ExitToast } from "#hooks/use-exit-toast.ts";
import type { PushCommands } from "#sync/use-push-commands.ts";

export type RunMutation = <Payload, A, E>(
  mutation: (workspaceId: WorkspaceId) => Atom.AtomResultFn<Payload, A, E>,
  payload: Payload
) => Promise<Exit.Exit<A, E>>;

export interface ActionContext {
  readonly self: ActiveWorkspaceMemberView;
  readonly workspace: WorkspaceView;
  readonly pushCommands: PushCommands;
  readonly runMutation: RunMutation;
  readonly exitToast: ExitToast;
  readonly navigate: UseNavigateResult<"/$workspaceSlug">;
  readonly confirm: <A, E>(
    confirmation: ActionConfirmation,
    write: () => Promise<Exit.Exit<A, E>>
  ) => Promise<Exit.Exit<A, E> | undefined>;
}

export type ActionViewer = Pick<ActionContext, "self">;

export interface ActionConfirmation {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

type ActionOutcome = Exit.Exit<unknown, unknown> | undefined;

type ActionResult = Promise<ActionOutcome> | undefined;

type ActionId = `${Lowercase<string>}.${Lowercase<string>}`;

export interface Action<Subject> {
  readonly id: ActionId;
  readonly label: string;
  readonly commandLabel?: string;
  readonly icon: (typeof Icons)[keyof typeof Icons];
  readonly hotkey?: Hotkey;
  readonly isAvailable: (subject: Subject, viewer: ActionViewer) => boolean;
  readonly run: (subject: Subject, context: ActionContext) => ActionResult;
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
  readonly run: (context: ActionContext) => ActionResult;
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
    run: (context): ActionResult => action.run(subject, context),
  };
}
