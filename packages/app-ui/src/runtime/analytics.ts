import { Cause, Context, Effect, Layer } from "effect";
import { posthog } from "posthog-js";
// External loading is off, so the bundle carries the script that catches uncaught errors.
import "posthog-js/dist/exception-autocapture";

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
  readonly reportUnexpectedFailure: (
    cause: Cause.Cause<unknown>
  ) => Effect.Effect<void>;
}

/** Product analytics and error reports. Only this module imports a provider SDK. */
export class Analytics extends Context.Service<Analytics, AnalyticsShape>()(
  "@recount/app-ui/Analytics"
) {
  static readonly noopLayer = Layer.succeed(
    Analytics,
    Analytics.of({
      identify: () => Effect.void,
      page: () => Effect.void,
      track: () => Effect.void,
      reportUnexpectedFailure: () => Effect.void,
    })
  );

  static readonly posthogLayer = (options: {
    readonly key: string;
    readonly host: string;
  }) =>
    Layer.sync(Analytics, () => {
      // Memory persistence stores nothing on the device, so no consent banner is necessary.
      // It also mints a new anonymous ID on every page load. `reuseAnonymousId` keeps
      // `identify()` from merging each of those IDs onto the person.
      // Everything that records more than the events and errors below stays off.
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
        capture_exceptions: true,
        disable_session_recording: true,
        disable_surveys: true,
        disable_external_dependency_loading: true,
        advanced_disable_flags: true,
      });

      return Analytics.of({
        identify: (user) =>
          Effect.sync(() => {
            posthog.register({ platform: user.platform });
            posthog.identify(user.id);
          }),
        page: (route) =>
          Effect.sync(() => {
            posthog.capture("$pageview", { route });
          }),
        track: ({ name, ...properties }) =>
          Effect.sync(() => {
            posthog.capture(name, properties);
          }),
        reportUnexpectedFailure: (cause) =>
          Effect.sync(() => {
            posthog.captureException(Cause.squash(cause));
          }),
      });
    });
}
