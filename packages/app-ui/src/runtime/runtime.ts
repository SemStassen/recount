import { Effect, ErrorReporter, Layer, ManagedRuntime } from "effect";
import type { Cause } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { env } from "#env.ts";
import { isUnexpectedFailure } from "#lib/failure-message.ts";
import { CommandOutbox } from "#sync/command-outbox.ts";

import type { AnalyticsEvent } from "./analytics-event.ts";
import { analyticsPosthogLayer } from "./analytics.posthog.ts";
import { Analytics } from "./analytics.ts";
import { AppRpcRequest } from "./app-rpc-client.ts";
import { appMemoMap } from "./atom-runtime.ts";
import { BetterAuthClient } from "./better-auth-client.ts";

function analyticsLayer() {
  if (
    env.VITE_POSTHOG_KEY === undefined ||
    env.VITE_POSTHOG_HOST === undefined
  ) {
    return Layer.merge(
      Analytics.noopLayer,
      Layer.effectDiscard(
        Effect.logInfo(
          "Analytics is not configured. Product events and error reports are not sent."
        )
      )
    );
  }

  return analyticsPosthogLayer({
    key: env.VITE_POSTHOG_KEY,
    host: env.VITE_POSTHOG_HOST,
  });
}

const appRuntimeLayer = Layer.mergeAll(
  CommandOutbox.layer.pipe(Layer.provideMerge(AppRpcRequest.layer)),
  BetterAuthClient.layer,
  analyticsLayer()
).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Reactivity.layer,
      Layer.succeed(AtomRegistry.AtomRegistry, appAtomRegistry),
      ErrorReporter.layer([
        ErrorReporter.make(({ error }) => {
          console.error(error);
        }),
      ])
    )
  )
);

export const appRuntime = ManagedRuntime.make(appRuntimeLayer, {
  memoMap: appMemoMap,
});

/** Sends a product event in the background, so the caller does not wait for it. */
export const track = (event: AnalyticsEvent): void => {
  appRuntime.runFork(
    Analytics.pipe(Effect.flatMap((analytics) => analytics.track(event)))
  );
};

/**
 * Reports a defect or a broken contract inside an Effect: to the console, and to PostHog when it
 * is configured. Failures that the operation declares are expected and not reported. A Cause or
 * error object is reported once, however often it is passed.
 */
export const reportUnexpectedCause = (
  cause: Cause.Cause<unknown>
): Effect.Effect<void> =>
  isUnexpectedFailure(cause) ? ErrorReporter.report(cause) : Effect.void;

/** Non-Effect boundary entry point for React error boundaries and QueryResult. */
export const reportUnexpectedFailure = (cause: Cause.Cause<unknown>): void => {
  if (isUnexpectedFailure(cause)) {
    appRuntime.runFork(ErrorReporter.report(cause));
  }
};

if (import.meta.hot) {
  // Release the old runtime's resources when HMR replaces this module.
  import.meta.hot.dispose(() => {
    void appRuntime.dispose();
  });
}
