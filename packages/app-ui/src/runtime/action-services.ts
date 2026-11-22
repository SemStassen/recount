import type { NavigateOptions, RegisteredRouter } from "@tanstack/react-router";
import { Context, Effect } from "effect";
import type { Exit } from "effect";
import type { Reactivity } from "effect/reactivity";

import { exitToast } from "#lib/exit-toast.ts";
import type { ExitToastOptions, ToastContent } from "#lib/exit-toast.ts";
import type { PartialFailureMessages } from "#lib/failure-message.ts";
import type { CommandOutbox } from "#sync/command-outbox.ts";

import type { AppRpcClient } from "./app-rpc-client.ts";

export interface ActionConfirmation {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

interface NavigationShape {
  readonly navigate: <const To extends string | undefined>(
    options: NavigateOptions<RegisteredRouter, string, To>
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
  readonly ask: <A, E, R>(
    confirmation: ActionConfirmation,
    write: Effect.Effect<Exit.Exit<A, E>, never, R>
  ) => Effect.Effect<void, never, R>;
}

export class Confirm extends Context.Service<Confirm, ConfirmShape>()(
  "@recount/app-ui/Confirm"
) {}

export type ActionServices =
  | CommandOutbox
  | AppRpcClient
  | Reactivity.Reactivity
  | Navigation
  | Toasts
  | Confirm;

export const navigate = <const To extends string | undefined>(
  options: NavigateOptions<RegisteredRouter, string, To>
) =>
  Navigation.pipe(Effect.flatMap((navigation) => navigation.navigate(options)));

export const confirm = <A, E, R>(
  confirmation: ActionConfirmation,
  write: Effect.Effect<Exit.Exit<A, E>, never, R>
) =>
  Confirm.pipe(Effect.flatMap((service) => service.ask(confirmation, write)));

export const toastExit = Effect.fnUntraced(function* <
  A,
  E,
  const M extends PartialFailureMessages<E>,
>(exit: Exit.Exit<A, E>, options: ExitToastOptions<E, M>) {
  const toast = exitToast(exit, options);

  if (toast !== undefined) {
    const toasts = yield* Toasts;

    yield* toasts.add(toast);
  }
});
