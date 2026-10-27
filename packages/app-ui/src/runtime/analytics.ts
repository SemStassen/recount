import { Context, Effect, Layer } from "effect";
import { posthog } from "posthog-js";

import { env } from "#env.ts";
import type { AppHost } from "#host/app-host.tsx";

/** Properties hold ids, counts and enums only. Never send names or text that users typed. */
export type AnalyticsEvent =
  | { readonly name: "workspace_created" }
  | { readonly name: "time_entry_created" }
  | { readonly name: "timer_started" }
  | {
      readonly name: "suggestion_reviewed";
      readonly decision: "accepted" | "dismissed";
    }
  | { readonly name: "projects_imported"; readonly count: number }
  | { readonly name: "member_invited" }
  | { readonly name: "report_exported" };

interface AnalyticsShape {
  readonly identify: (user: {
    readonly id: string;
    readonly platform: AppHost["platform"];
  }) => Effect.Effect<void>;
  /** Takes the route pattern, so ids in the URL do not split one screen into many. */
  readonly page: (route: string) => Effect.Effect<void>;
  readonly track: (event: AnalyticsEvent) => Effect.Effect<void>;
}

/** Product analytics. Only this module imports the provider SDK. */
export class Analytics extends Context.Service<Analytics, AnalyticsShape>()(
  "@recount/Analytics"
) {
  static readonly layer = Layer.sync(Analytics, () => {
    const key = env.VITE_POSTHOG_KEY;

    if (key === undefined) {
      return Analytics.of({
        identify: () => Effect.void,
        page: () => Effect.void,
        track: () => Effect.void,
      });
    }

    // Memory persistence stores nothing on the device, so no consent banner is necessary.
    // Everything that records more than the events below stays off.
    posthog.init(key, {
      api_host: env.VITE_POSTHOG_HOST,
      defaults: "2025-11-30",
      persistence: "memory",
      person_profiles: "identified_only",
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      capture_heatmaps: false,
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
  });
}
