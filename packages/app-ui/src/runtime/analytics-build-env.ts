import { Config } from "effect";

const posthogEnv = Config.all({
  VITE_POSTHOG_KEY: Config.NonEmptyString("VITE_POSTHOG_KEY"),
  VITE_POSTHOG_HOST: Config.NonEmptyString("VITE_POSTHOG_HOST"),
});

/**
 * The build env the analytics adapter needs. A release requires it; any other build turns
 * analytics off when the settings are left out.
 */
export const analyticsBuildEnv = (options: { readonly isRelease: boolean }) => {
  if (options.isRelease) {
    return posthogEnv;
  }

  return posthogEnv.pipe(Config.withDefault({}));
};
