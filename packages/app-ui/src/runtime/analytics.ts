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
}

export const trackEvent = (event: AnalyticsEvent) =>
  Analytics.pipe(Effect.flatMap((analytics) => analytics.track(event)));
