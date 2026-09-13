import type { Path } from "effect";

export const trackerDataDirectory = (path: Path.Path): string => {
  const configured = process.env.RECOUNT_DESKTOP_DATA_DIR;
  if (configured !== undefined && configured !== "") {
    return path.resolve(configured);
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
      process.env.LOCALAPPDATA ?? path.join(homeDirectory, "AppData", "Local"),
      "Recount"
    );
  }
  return path.join(
    process.env.XDG_STATE_HOME ?? path.join(homeDirectory, ".local", "state"),
    "recount"
  );
};
