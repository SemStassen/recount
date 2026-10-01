import nodePath from "node:path";
import process from "node:process";

import type { Path } from "effect";
import { Config, ConfigProvider, Effect } from "effect";

export const trackerDataDirectory = (
  path: Path.Path,
  appData?: string
): string => {
  const configured = configuredDataDirectory();

  if (configured !== undefined) {
    return path.resolve(configured);
  }

  if (appData !== undefined) {
    return path.join(appData, "Recount");
  }

  const homeDirectory =
    process.env.HOME ?? process.env.USERPROFILE ?? process.cwd();

  if (process.platform === "darwin") {
    return path.join(
      homeDirectory,
      "Library",
      "Application Support",
      "Recount"
    );
  }

  if (process.platform === "win32") {
    return path.join(
      process.env.APPDATA ?? path.join(homeDirectory, "AppData", "Roaming"),
      "Recount"
    );
  }

  return path.join(
    process.env.XDG_CONFIG_HOME ?? path.join(homeDirectory, ".config"),
    "Recount"
  );
};

const configuredDataDirectory = () => {
  // Electron profile paths must be resolved synchronously before app readiness.
  const directory = Effect.runSync(
    Config.string("RECOUNT_DESKTOP_DATA_DIR")
      .pipe(Config.withDefault(""))
      .parse(ConfigProvider.fromEnv())
  );

  return directory === "" ? undefined : directory;
};

/** Keep each role's Chromium profile and singleton lock independent. */
// Preserve existing profile directory names so this naming change retains user data and locks.
export const desktopProfileDirectory = (
  appData: string,
  role: "desktop" | "tracker"
): string => {
  const directory = configuredDataDirectory();

  if (directory !== undefined) {
    return nodePath.join(
      directory,
      role === "desktop" ? "dashboard-profile" : "electron-profile"
    );
  }

  return nodePath.join(
    appData,
    role === "desktop" ? "Recount Dashboard" : "Recount Tracker"
  );
};
