import { Config, Effect, Path } from "effect";

/** Electron's profile and local capture data share one directory; tests isolate it. */
export const desktopDataDirectory = Effect.fn("desktop/desktopDataDirectory")(
  function* (appData: string) {
    const path = yield* Path.Path;

    const configured = yield* Config.NonEmptyString(
      "RECOUNT_DESKTOP_DATA_DIR"
    ).pipe(Config.withDefault(null));

    if (configured !== null) {
      return path.resolve(configured);
    }

    return path.join(appData, "Recount");
  }
);
