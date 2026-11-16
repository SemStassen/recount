import { Config, Option } from "effect";

const posthogEnv = Config.all({
  VITE_POSTHOG_KEY: Config.NonEmptyString("VITE_POSTHOG_KEY"),
  VITE_POSTHOG_HOST: Config.NonEmptyString("VITE_POSTHOG_HOST"),
});

/** A release must report to PostHog. Any other build sends nothing when the settings are left out. */
export const analyticsBuildEnv = (options: { readonly isRelease: boolean }) => {
  if (options.isRelease) {
    return posthogEnv;
  }

  return Config.option(posthogEnv).pipe(
    Config.map(Option.getOrElse(() => ({})))
  );
};
