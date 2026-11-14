import { Cause, Effect, Layer, Logger, LogLevel } from "effect";
import { posthog } from "posthog-js";
// External loading is off, so the bundle carries the script that catches uncaught errors.
import "posthog-js/dist/exception-autocapture";

import { Analytics } from "./analytics.ts";

/** Sends product analytics and error reports to PostHog. Only this module imports its SDK. */
export const posthogLayer = (options: {
  readonly key: string;
  readonly host: string;
}) =>
  Layer.merge(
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
      });
    }),
    // An Error log that carries a Cause becomes an error report. The console keeps its copy.
    Logger.layer(
      [
        Logger.make(({ cause, logLevel }) => {
          if (
            LogLevel.isGreaterThanOrEqualTo(logLevel, "Error") &&
            cause.reasons.length > 0
          ) {
            posthog.captureException(Cause.squash(cause));
          }
        }),
      ],
      { mergeWithExisting: true }
    )
  );
