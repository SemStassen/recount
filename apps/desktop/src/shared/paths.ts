import { Config, Effect, Path } from "effect";

export const desktopApplicationNames = {
  application: "Recount Application",
  recorder: "Recount Recorder",
} as const;

const configuredDataDirectory = Config.nonEmptyString(
  "RECOUNT_DESKTOP_DATA_DIR"
).pipe(Config.withDefault(null));

export const recorderDataDirectory = Effect.fn("desktop/recorderDataDirectory")(
  function* (appData: string) {
    const path = yield* Path.Path;
    const configured = yield* configuredDataDirectory;

    if (configured !== null) {
      return path.resolve(configured);
    }

    return path.join(appData, "Recount");
  }
);

/** Keep the desktop product's runtime profiles and singleton locks independent. */
export const desktopProfileDirectory = Effect.fn(
  "desktop/desktopProfileDirectory"
)(function* (appData: string, role: "application" | "recorder") {
  const path = yield* Path.Path;
  const directory = yield* configuredDataDirectory;

  if (directory !== null) {
    return path.join(directory, `${role}-profile`);
  }

  return path.join(appData, desktopApplicationNames[role]);
});
