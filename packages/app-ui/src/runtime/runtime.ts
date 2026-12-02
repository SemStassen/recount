import { Effect, ErrorReporter, Layer, ManagedRuntime } from "effect";
import type { Cause } from "effect";
import { KeyValueStore } from "effect/persistence";
import { Atom, AtomRegistry, Reactivity } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { CommandClient } from "#command/command-client.ts";
import { CommandOutbox } from "#command/command-outbox.ts";
import { CommandRpcClient } from "#command/command-rpc-client.ts";
import { env } from "#env.ts";
import { shouldReportFailure } from "#lib/failure-message.ts";

import type { AnalyticsEvent } from "./analytics-event.ts";
import { analyticsPosthogLayer } from "./analytics.posthog.ts";
import { Analytics } from "./analytics.ts";
import { appToastManager } from "./app-toast-manager.ts";
import { AtomRpcClient } from "./atom-rpc-client.ts";
import { BetterAuthClient } from "./better-auth-client.ts";
import { protocolHttpLayer } from "./protocol-http-layer.ts";
import { Toaster } from "./ui-services.ts";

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

const commandLayer = CommandClient.layer.pipe(
  Layer.provide(CommandOutbox.layer),
  Layer.provide(CommandRpcClient.layer)
);

const toasterLayer = Layer.succeed(Toaster, {
  add: (toast) =>
    Effect.sync(() => {
      appToastManager.add(toast);
    }),
});

const appLayer = Layer.mergeAll(
  commandLayer,
  AtomRpcClient.layer,
  BetterAuthClient.layer,
  toasterLayer,
  analyticsLayer()
).pipe(
  Layer.provide(protocolHttpLayer),
  Layer.provideMerge(
    Layer.mergeAll(
      Reactivity.layer,
      ErrorReporter.layer([
        ErrorReporter.make(({ error }) => {
          console.error(error);
        }),
      ])
    )
  )
);

// Both runtimes build the app layer in this memo map. Thus they share one instance of each
// service, such as the Reactivity that refreshes queries after a write.
const memoMap = Layer.makeMemoMapUnsafe();
const atomContext = Atom.context({ memoMap });

export const appAtomRuntime = atomContext(appLayer);

export const localStorageAtomRuntime = atomContext(
  Layer.unwrap(
    Effect.try(() => localStorage).pipe(
      Effect.match({
        onFailure: () => KeyValueStore.layerMemory,
        onSuccess: (storage) => KeyValueStore.layerStorage(() => storage),
      })
    )
  )
);

export const appRuntime = ManagedRuntime.make(
  appLayer.pipe(
    Layer.provideMerge(
      Layer.succeed(AtomRegistry.AtomRegistry, appAtomRegistry)
    )
  ),
  { memoMap }
);

/** Sends a product event in the background, so the caller does not wait for it. */
export const track = (event: AnalyticsEvent): void => {
  appRuntime.runFork(
    Analytics.pipe(Effect.flatMap((analytics) => analytics.track(event)))
  );
};

/**
 * Reports a defect, broken contract, or declared failure without a user message: to the console,
 * and to PostHog when configured. A Cause or error object is reported once, however often it is passed.
 */
export const reportFailure = (
  cause: Cause.Cause<unknown>,
  errorMessages?: Readonly<Record<string, string | undefined>>
): Effect.Effect<void> =>
  shouldReportFailure(cause, errorMessages)
    ? ErrorReporter.report(cause)
    : Effect.void;

/** Non-Effect boundary entry point for React error boundaries and QueryResult. */
export const reportFailureSync = (cause: Cause.Cause<unknown>): void => {
  if (shouldReportFailure(cause)) {
    appRuntime.runFork(ErrorReporter.report(cause));
  }
};

if (import.meta.hot) {
  // Release the old runtime's resources when HMR replaces this module.
  import.meta.hot.dispose(() => {
    void appRuntime.dispose();
  });
}
