import { Context, Effect, Layer } from "effect";

import type { AppHost } from "#host/app-host.tsx";

import type { AnalyticsEvent } from "./analytics-event.ts";

interface AnalyticsShape {
  readonly identify: (user: {
    readonly id: string;
    readonly platform: AppHost["platform"];
  }) => Effect.Effect<void>;
  /** Takes the route pattern, so ids in the URL do not split one screen into many. */
  readonly page: (route: string) => Effect.Effect<void>;
  readonly track: (event: AnalyticsEvent) => Effect.Effect<void>;
}

/** Product analytics. Only this module imports a provider SDK. */
export class Analytics extends Context.Service<Analytics, AnalyticsShape>()(
  "@recount/app-ui/Analytics"
) {
  static readonly noopLayer = Layer.succeed(
    Analytics,
    Analytics.of({
      identify: () => Effect.void,
      page: () => Effect.void,
      track: () => Effect.void,
    })
  );

  static readonly posthogLayer = (options: {
    readonly key: string;
    readonly host: string;
  }) =>
    Layer.effect(
      Analytics,
      Effect.gen(function* () {
        const client = yield* Effect.cached(
          Effect.promise(async () => {
            // The slim build leaves out autocapture, replay, surveys and the other extensions,
            // which the options below turn off anyway.
            const { posthog } =
              // oxlint-disable-next-line recount/no-dynamic-import -- Keep PostHog out of the first load.
              await import("posthog-js/dist/module.slim.no-external");

            // Memory persistence stores nothing on the device, so no consent banner is necessary.
            // It also mints a new anonymous ID on every page load. `reuseAnonymousId` keeps
            // `identify()` from merging each of those IDs onto the person.
            // Everything that records more than the events below stays off.
            posthog.init(options.key, {
              api_host: options.host,
              defaults: "2025-11-30",
              persistence: "memory",
              person_profiles: "identified_only",
              reuseAnonymousId: true,
              autocapture: false,
              capture_pageview: false,
              capture_pageleave: false,
              capture_heatmaps: false,
              disable_session_recording: true,
              disable_surveys: true,
              disable_external_dependency_loading: true,
              advanced_disable_flags: true,
            });

            return posthog;
          })
        );

        return Analytics.of({
          identify: (user) =>
            Effect.map(client, (posthog) => {
              posthog.register({ platform: user.platform });
              posthog.identify(user.id);
            }),
          page: (route) =>
            Effect.map(client, (posthog) => {
              posthog.capture("$pageview", { route });
            }),
          track: ({ name, ...properties }) =>
            Effect.map(client, (posthog) => {
              posthog.capture(name, properties);
            }),
        });
      })
    );
}
