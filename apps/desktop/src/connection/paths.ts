import process from "node:process";

import type { Path } from "effect";

export const trackerDataDirectory = (
  path: Path.Path,
  appData?: string
): string => {
  const configured = process.env.RECOUNT_DESKTOP_DATA_DIR;

  if (configured !== undefined && configured !== "") {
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
