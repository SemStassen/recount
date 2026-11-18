import { Effect, ErrorReporter, Layer } from "effect";

import { Analytics } from "./analytics.ts";

/** Sends product analytics and error reports to PostHog. Only this module imports its SDK. */
export const analyticsPosthogLayer = (options: {
  readonly key: string;
  readonly host: string;
}) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const client = yield* Effect.cached(
        Effect.promise(async () => {
          // oxlint-disable-next-line recount/no-dynamic-import -- Keep PostHog out of the first load.
          const { posthog } = await import("posthog-js");
          // External loading is off, so the bundle carries the script that catches uncaught errors.
          // oxlint-disable-next-line recount/no-dynamic-import -- Keep PostHog out of the first load.
          await import("posthog-js/dist/exception-autocapture");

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

          return posthog;
        })
      );

      const context = yield* Effect.context();

      return Layer.merge(
        Layer.succeed(
          Analytics,
          Analytics.of({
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
          })
        ),
        ErrorReporter.layer(
          [
            ErrorReporter.make(({ error, attributes }) => {
              Effect.runForkWith(context)(
                Effect.map(client, (posthog) => {
                  posthog.captureException(error, attributes);
                })
              );
            }),
          ],
          { mergeWithExisting: true }
        )
      );
    })
  );
