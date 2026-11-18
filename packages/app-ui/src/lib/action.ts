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
  /**
   * Asks in the shared confirm dialog, then runs `write`. The dialog stays open when the write
   * fails. Resolves `undefined` when the person cancels. A question that needs its own body, such
   * as typing a name, is a feature dialog built on `ConfirmDialogContent` that `run` opens instead.
   */
  readonly confirm: <A, E>(
    confirmation: ActionConfirmation,
    write: () => Promise<Exit.Exit<A, E>>
  ) => Promise<Exit.Exit<A, E> | undefined>;
}

export interface ActionConfirmation {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

/** The write's outcome, or `undefined` when the person cancelled. */
type ActionOutcome = Exit.Exit<unknown, unknown> | undefined;

/**
 * A promise while the action works, so its surface shows it as busy. `undefined` when the action
 * only opened something, such as a create dialog.
 */
export type ActionResult = Promise<ActionOutcome> | undefined;

/** `<entity>.<verb>`, such as `"project.delete"`. */
type ActionId = `${Lowercase<string>}.${Lowercase<string>}`;

/**
 * One verb a person can run on a subject, such as "Archive" on a Project. Row menus, page headers
 * and the command menu render the same definition, so its label, rule and shortcut live here once.
 * Surfaces run it with `runAction`. An action that asks first asks inside `run`, through
 * `context.confirm`, so no caller can skip the question.
 */
export interface Action<Subject> {
  /** Stable name for keys, telemetry and recents. Never shown, never renamed. */
  readonly id: ActionId;
  readonly label: string;
  /** More words the command menu matches, such as "remove" for Delete. */
  readonly keywords?: ReadonlyArray<string>;
  readonly icon: (typeof Icons)[keyof typeof Icons];
  readonly hotkey?: Hotkey;
  readonly isAvailable: (subject: Subject, context: ActionContext) => boolean;
  readonly run: (subject: Subject, context: ActionContext) => ActionResult;
}

/** `Subject` is `undefined` for an action on nothing, such as "New project". */
export const defineAction = <Subject = undefined>(action: Action<Subject>) =>
  action;

/** An action with its subject filled in, for surfaces that hold actions of several subjects. */
export interface BoundAction {
  readonly id: ActionId;
  readonly label: string;
  readonly keywords: ReadonlyArray<string>;
  readonly icon: Action<never>["icon"];
  readonly hotkey: Hotkey | undefined;
  readonly isAvailable: (context: ActionContext) => boolean;
  readonly run: (
    context: ActionContext,
    surface: ActionSurface
  ) => ActionResult;
}

/** Where a person ran an action from. */
export type ActionSurface = "button" | "menu" | "command-menu" | "hotkey";

/** The one place an action runs. Surfaces call it, never `action.run`, so a later hook such as telemetry sees every run. */
export function runAction<Subject>(
  action: Action<Subject>,
  subject: Subject,
  context: ActionContext,
  // Not read yet: it is the hook point for telemetry and recents.
  _surface: ActionSurface
): ActionResult {
  return action.run(subject, context);
}

export function bindAction<Subject>(
  action: Action<Subject>,
  subject: Subject
): BoundAction {
  return {
    id: action.id,
    label: action.label,
    keywords: action.keywords ?? [],
    icon: action.icon,
    hotkey: action.hotkey,
    isAvailable: (context) => action.isAvailable(subject, context),
    run: (context, surface): ActionResult =>
      runAction(action, subject, context, surface),
  };
}
