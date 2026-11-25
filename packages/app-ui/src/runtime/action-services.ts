import type {
  NavigateOptions,
  RegisteredRouter,
  ToOptions,
} from "@tanstack/react-router";
import { Context, Effect, Exit } from "effect";
import type { Reactivity } from "effect/reactivity";

import { exitToast } from "#lib/exit-toast.ts";
import type { ExitToastOptions, ToastContent } from "#lib/exit-toast.ts";
import type { PartialFailureMessages } from "#lib/failure-message.ts";
import type { CommandOutbox } from "#sync/command-outbox.ts";

import type { AppRpcRequest } from "./app-rpc-client.ts";
import type { BetterAuthClient } from "./better-auth-client.ts";
import type { CurrentWorkspace } from "./current-workspace.ts";
import { reportUnexpectedCause } from "./runtime.ts";

export interface ActionConfirmation {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

interface NavigationShape {
  readonly navigateTo: <const To extends string | undefined>(
    options: NavigateOptions<RegisteredRouter, string, To>
  ) => Effect.Effect<void>;
  readonly navigateAwayFrom: <
    const From extends string | undefined,
    const To extends string | undefined,
  >(
    from: ToOptions<RegisteredRouter, "/", From>,
    to: NavigateOptions<RegisteredRouter, string, To>
  ) => Effect.Effect<void>;
}

export class Navigation extends Context.Service<Navigation, NavigationShape>()(
  "@recount/app-ui/Navigation"
) {}

interface ToastsShape {
  readonly add: (toast: ToastContent) => Effect.Effect<void>;
}

export class Toasts extends Context.Service<Toasts, ToastsShape>()(
  "@recount/app-ui/Toasts"
) {}

interface ConfirmShape {
  readonly ask: (confirmation: ActionConfirmation) => Effect.Effect<boolean>;
}

export class Confirm extends Context.Service<Confirm, ConfirmShape>()(
  "@recount/app-ui/Confirm"
) {}

export type ActionServices =
  | CommandOutbox
  | AppRpcRequest
  | BetterAuthClient
  | Reactivity.Reactivity
  | CurrentWorkspace
  | Navigation
  | Toasts
  | Confirm;

export const navigateTo = <const To extends string | undefined>(
  options: NavigateOptions<RegisteredRouter, string, To>
) =>
  Navigation.pipe(
    Effect.flatMap((navigation) => navigation.navigateTo(options))
  );

export const navigateAwayFrom = <
  const From extends string | undefined,
  const To extends string | undefined,
>(
  from: ToOptions<RegisteredRouter, "/", From>,
  to: NavigateOptions<RegisteredRouter, string, To>
) =>
  Navigation.pipe(
    Effect.flatMap((navigation) => navigation.navigateAwayFrom(from, to))
  );

export const askConfirmation = (confirmation: ActionConfirmation) =>
  Confirm.pipe(Effect.flatMap((service) => service.ask(confirmation)));

export const showExitToast = Effect.fnUntraced(function* <
  A,
  E,
  const M extends PartialFailureMessages<E>,
>(exit: Exit.Exit<A, E>, options: ExitToastOptions<A, E, M>) {
  if (Exit.isFailure(exit)) {
    yield* reportUnexpectedCause(exit.cause);
  }

  const toast = exitToast(exit, options);

  if (toast !== undefined) {
    const toasts = yield* Toasts;

    yield* toasts.add(toast);
  }
});
