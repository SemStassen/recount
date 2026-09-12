import { homedir, platform } from "node:os";
import path from "node:path";

export const trackerDataDirectory = (): string => {
  const configured = process.env.RECOUNT_DESKTOP_DATA_DIR;
  if (configured !== undefined && configured !== "") {
    return path.resolve(configured);
  }

  if (platform() === "darwin") {
    return path.join(homedir(), "Library", "Application Support", "Recount");
  }
  if (platform() === "win32") {
    return path.join(
      process.env.LOCALAPPDATA ?? path.join(homedir(), "AppData", "Local"),
      "Recount"
    );
  }
  return path.join(
    process.env.XDG_STATE_HOME ?? path.join(homedir(), ".local", "state"),
    "recount"
  );
};

export const trackerSocketPath = (dataDirectory: string): string =>
  process.platform === "win32"
    ? "\\\\.\\pipe\\recount-desktop-tracker"
    : path.join(dataDirectory, "tracker.sock");

export const trackerDescriptorPath = (dataDirectory: string): string =>
  path.join(dataDirectory, "tracker.json");

export const trackerLockPath = (dataDirectory: string): string =>
  path.join(dataDirectory, "tracker.lock");
