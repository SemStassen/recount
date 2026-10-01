import { spawn } from "node:child_process";

import { Effect } from "effect";
import { app } from "electron";

// Electron forwards these arguments to the existing desktop main process through its singleton lock.
// Keep encoding and detection together so callers never need the wire flag.
// Preserve the existing singleton-message flag for compatibility.
const quitDesktopArgument = "--quit-dashboard";

export const isDesktopQuitRequested = (args: ReadonlyArray<string>): boolean =>
  args.includes(quitDesktopArgument);

/** Launch another process from the same desktop package. */
const launchDesktopProcess = (args: Array<string>) => {
  if (!app.isPackaged) {
    args.unshift(app.getAppPath());
  }

  const child = spawn(process.execPath, args, {
    detached: true,
    stdio: "ignore",
  });

  child.on("error", (error) => {
    Effect.runSync(
      Effect.logError("Could not launch the desktop main process", error)
    );
  });
  child.unref();
};

export const launchDesktop = () => {
  launchDesktopProcess([]);
};

/** Ask the desktop main process to quit; its existing instance handles the singleton message. */
export const quitDesktop = () => {
  launchDesktopProcess([quitDesktopArgument]);
};
