import type {
  NavigateOptions,
  RegisteredRouter,
  ToOptions,
  useRouter,
} from "@tanstack/react-router";
import { Context, Effect } from "effect";
import type { AtomRegistry, Reactivity } from "effect/reactivity";

import type { CommandClient } from "#command/command-client.ts";
import type { ToastContent } from "#lib/make-exit-toast.ts";

import type { Analytics } from "./analytics.ts";
import type { AtomRpcClient } from "./atom-rpc-client.ts";
import type { AuthClient } from "./auth-client.ts";
import type { CurrentWorkspace } from "./current-workspace.ts";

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
    options: ToOptions<RegisteredRouter, From, To> & {
      readonly fuzzy?: boolean;
    }
  ) => Effect.Effect<boolean>;
}

export class Navigation extends Context.Service<Navigation, NavigationShape>()(
  "@recount/app-ui/Navigation"
) {}

export const provideNavigation = (router: ReturnType<typeof useRouter>) =>
  Effect.provideService(Navigation, {
    navigateTo: (options) =>
      Effect.promise(async () => {
        await router.navigate(options);
      }),
    isOnRoute: (options) =>
      Effect.sync(() => router.matchRoute(options) !== false),
  });

interface ToastsShape {
  readonly add: (toast: ToastContent) => Effect.Effect<void>;
}

export class Toasts extends Context.Service<Toasts, ToastsShape>()(
  "@recount/app-ui/Toasts"
) {}

export type UserUiServices =
  | CommandClient
  | AtomRpcClient
  | AuthClient
  | Reactivity.Reactivity
  | AtomRegistry.AtomRegistry
  | Navigation
  | Toasts
  | Analytics;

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
  options: ToOptions<RegisteredRouter, From, To> & {
    readonly fuzzy?: boolean;
  }
) =>
  Navigation.pipe(
    Effect.flatMap((navigation) => navigation.isOnRoute(options))
  );
