import type {
  NavigateOptions,
  RegisteredRouter,
  ToOptions,
} from "@tanstack/react-router";
import { Context, Effect } from "effect";
import type { AtomRegistry, Reactivity } from "effect/reactivity";

import type { CommandClient } from "#command/command-client.ts";
import type { ToastContent } from "#lib/exit-toast.ts";

import type { AtomRpcClient } from "./atom-rpc-client.ts";
import type { BetterAuthClient } from "./better-auth-client.ts";
import type { CurrentWorkspace } from "./current-workspace.ts";

export interface ConfirmationPrompt {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

interface NavigationShape {
  readonly navigateTo: <
    const To extends string | undefined,
    const From extends string = string,
  >(
    options: NavigateOptions<RegisteredRouter, From, To>
  ) => Effect.Effect<void>;
  readonly isOnRoute: <
    const To extends string | undefined,
    const From extends string = "/",
  >(
    options: ToOptions<RegisteredRouter, From, To>
  ) => Effect.Effect<boolean>;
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

export type WorkspaceUiServices = UserUiServices | CurrentWorkspace;

export const navigateTo = <
  const To extends string | undefined,
  const From extends string = string,
>(
  options: NavigateOptions<RegisteredRouter, From, To>
) =>
  Navigation.pipe(
    Effect.flatMap((navigation) => navigation.navigateTo(options))
  );

export const isOnRoute = <
  const To extends string | undefined,
  const From extends string = "/",
>(
  options: ToOptions<RegisteredRouter, From, To>
) =>
  Navigation.pipe(
    Effect.flatMap((navigation) => navigation.isOnRoute(options))
  );

export const askConfirmation = (confirmation: ConfirmationPrompt) =>
  Confirmation.pipe(Effect.flatMap((service) => service.ask(confirmation)));
