import type { useRouter } from "@tanstack/react-router";
import { Cause, Effect } from "effect";

import { failureMessage } from "#lib/failure-message.ts";

import { reportFailure } from "./runtime.ts";
import type { UserUiServices } from "./ui-services.ts";
import { Navigation, Toasts } from "./ui-services.ts";
import type { ToastedFailure } from "./with-exit-toast.ts";

export type NavigationRouter = Pick<
  ReturnType<typeof useRouter>,
  "navigate" | "matchRoute"
>;

export const withDefectToastAndNavigation = <A>(
  effect: Effect.Effect<A, ToastedFailure, UserUiServices>,
  router: NavigationRouter
) =>
  effect.pipe(
    Effect.tapCause((cause) =>
      Cause.hasInterruptsOnly(cause) || Cause.hasFails(cause)
        ? Effect.void
        : Toasts.pipe(
            Effect.flatMap((toasts) =>
              toasts.add({
                type: "error",
                title: failureMessage(cause),
              })
            ),
            Effect.andThen(reportFailure(cause))
          )
    ),
    Effect.provideService(Navigation, {
      navigateTo: (options) =>
        Effect.promise(async () => {
          await router.navigate(options);
        }),
      isOnRoute: (options) =>
        Effect.sync(() => router.matchRoute(options) !== false),
    })
  );
