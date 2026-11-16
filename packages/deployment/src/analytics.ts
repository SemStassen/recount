import { Config, Effect } from "effect";

/**
 * The PostHog settings an interface build is given. A release dies without them, so it cannot
 * ship without analytics and error reports.
 */
export const analyticsBuildEnv = Effect.fn("analyticsBuildEnv")(
  function* (options: { readonly isRelease: boolean }) {
    const env = yield* Config.all({
      VITE_POSTHOG_KEY: Config.String("VITE_POSTHOG_KEY").pipe(
        Config.withDefault("")
      ),
      VITE_POSTHOG_HOST: Config.String("VITE_POSTHOG_HOST").pipe(
        Config.withDefault("")
      ),
    });

    if (
      options.isRelease &&
      (env.VITE_POSTHOG_KEY === "" || env.VITE_POSTHOG_HOST === "")
    ) {
      return yield* Effect.die(
        new Error(
          "Set VITE_POSTHOG_KEY and VITE_POSTHOG_HOST in .env.production before a release."
        )
      );
    }

    return env;
  }
);
