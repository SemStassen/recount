import type { WorkspaceId } from "@recount/kernel";
import type { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import type { UseNavigateResult } from "@tanstack/react-router";
import type { Exit } from "effect";
import type { Atom } from "effect/reactivity";

import type { ActiveWorkspaceMemberView } from "#atoms/workspace-members.ts";
import type { ExitToast } from "#hooks/use-exit-toast.ts";
import type { PushCommands } from "#sync/use-push-commands.ts";

/** Runs a server mutation of the open Workspace, such as suspending a Member. */
export type RunMutation = <Payload, A, E>(
  mutation: (workspaceId: WorkspaceId) => Atom.AtomResultFn<Payload, A, E>,
  payload: Payload
) => Promise<Exit.Exit<A, E>>;

/** What every action may use. Surfaces build it with `useActionContext`. */
export interface ActionContext {
  readonly self: ActiveWorkspaceMemberView;
  readonly pushCommands: PushCommands;
  readonly runMutation: RunMutation;
  readonly exitToast: ExitToast;
  readonly navigate: UseNavigateResult<"/$workspaceSlug">;
}

interface ActionConfirmation {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

/** The write's outcome, so a confirmation stays open after a failure. */
export type ActionResult = Promise<Exit.Exit<unknown, unknown>> | undefined;

/**
 * One verb a person can run on a subject, such as "Archive" on a Project. Row menus, page headers
 * and the command menu render the same definition, so its label, rule and shortcut live here once.
 */
export interface Action<Subject> {
  readonly label: string;
  readonly icon: (typeof Icons)[keyof typeof Icons];
  readonly hotkey?: Hotkey;
  /** Ask before running, in the shared confirm dialog. */
  readonly confirm?: (subject: Subject) => ActionConfirmation;
  readonly isAvailable: (subject: Subject, context: ActionContext) => boolean;
  readonly run: (subject: Subject, context: ActionContext) => ActionResult;
}

/** `Subject` is `undefined` for an action on nothing, such as "New project". */
export const defineAction = <Subject = undefined>(action: Action<Subject>) =>
  action;

/** An action with its subject filled in, for surfaces that hold actions of several subjects. */
export interface BoundAction {
  readonly label: string;
  readonly icon: Action<never>["icon"];
  readonly hotkey: Hotkey | undefined;
  readonly confirmation: ActionConfirmation | undefined;
  readonly isAvailable: (context: ActionContext) => boolean;
  readonly run: (context: ActionContext) => ActionResult;
}

export function bindAction<Subject>(
  action: Action<Subject>,
  subject: Subject
): BoundAction {
  return {
    label: action.label,
    icon: action.icon,
    hotkey: action.hotkey,
    confirmation: action.confirm?.(subject),
    isAvailable: (context) => action.isAvailable(subject, context),
    run: (context): ActionResult => action.run(subject, context),
  };
}
