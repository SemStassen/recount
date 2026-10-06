import { Effect } from "effect";
import { app } from "electron";

import { isApplicationQuitRequested } from "./application-process.ts";
import { desktopApplicationNames, desktopProfileDirectory } from "./paths.ts";

/** Must complete without suspension, before Electron readiness or bundle loading. */
export const prepareDesktop = Effect.fn("desktop/prepareDesktop")(function* (
  role: "application" | "recorder"
) {
  app.setName(desktopApplicationNames[role]);
  app.setPath(
    "userData",
    yield* desktopProfileDirectory(app.getPath("appData"), role)
  );
  const hasSingleInstanceLock = app.requestSingleInstanceLock();

  return (
    hasSingleInstanceLock &&
    !(role === "application" && isApplicationQuitRequested(process.argv))
  );
});
