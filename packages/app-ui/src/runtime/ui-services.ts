import type {
  NavigateOptions,
  RegisteredRouter,
  ToOptions,
} from "@tanstack/react-router";
import { Context, Effect, Exit } from "effect";
import type { AtomRegistry, Reactivity } from "effect/reactivity";

import type { CommandClient } from "#command/command-client.ts";
import { exitToast } from "#lib/exit-toast.ts";
import type { ExitToastOptions, ToastContent } from "#lib/exit-toast.ts";
import type { PartialFailureMessages } from "#lib/failure-message.ts";

import type { AtomRpcClient } from "./atom-rpc-client.ts";
import type { BetterAuthClient } from "./better-auth-client.ts";
import type { CurrentWorkspace } from "./current-workspace.ts";
import { reportUnexpectedCause } from "./runtime.ts";

export interface ConfirmationPrompt {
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

interface ToasterShape {
  readonly add: (toast: ToastContent) => Effect.Effect<void>;
}

export class Toaster extends Context.Service<Toaster, ToasterShape>()(
  "@recount/app-ui/Toaster"
) {}

interface ConfirmationShape {
  readonly ask: (confirmation: ConfirmationPrompt) => Effect.Effect<boolean>;
}

export class Confirmation extends Context.Service<
  Confirmation,
  ConfirmationShape
>()("@recount/app-ui/Confirmation") {}

export type UserUiServices =
  | CommandClient
  | AtomRpcClient
  | BetterAuthClient
  | Reactivity.Reactivity
  | AtomRegistry.AtomRegistry
  | Navigation
  | Toaster
  | Confirmation;

export type UiServices = UserUiServices | CurrentWorkspace;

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

export const askConfirmation = (confirmation: ConfirmationPrompt) =>
  Confirmation.pipe(Effect.flatMap((service) => service.ask(confirmation)));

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
    const toaster = yield* Toaster;

    yield* toaster.add(toast);
  }
});
