import type { useRouter } from "@tanstack/react-router";
import { Cause, Effect } from "effect";

import { failureMessage } from "#lib/failure-message.ts";

import { reportFailure } from "./runtime.ts";
import type { UserUiServices } from "./ui-services.ts";
import { Navigation, Toaster } from "./ui-services.ts";
import type { ToastedFailure } from "./with-exit-toast.ts";

export type RunRouter = Pick<
  ReturnType<typeof useRouter>,
  "navigate" | "matchRoute"
>;

export const toUserRun = <A>(
  effect: Effect.Effect<A, ToastedFailure, UserUiServices>,
  router: RunRouter
) =>
  effect.pipe(
    Effect.tapCause((cause) =>
      Cause.hasInterruptsOnly(cause) || Cause.hasFails(cause)
        ? Effect.void
        : Toaster.pipe(
            Effect.flatMap((toaster) =>
              toaster.add({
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
