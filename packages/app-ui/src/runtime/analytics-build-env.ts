import { Config, Option } from "effect";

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

  // Vite also reads .env.production into this build, so analytics is turned off by name.
  return Config.option(posthogEnv).pipe(
    Config.map(
      Option.getOrElse(() => ({ VITE_POSTHOG_KEY: "", VITE_POSTHOG_HOST: "" }))
    )
  );
};
