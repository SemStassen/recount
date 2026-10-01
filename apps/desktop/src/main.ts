import nodePath from "node:path";
import { pathToFileURL } from "node:url";

import { app } from "electron";

import { startDashboard } from "./app/main.ts";

// Select the process role before either runtime acquires its own singleton lock.
const openedAtLogin =
  process.platform === "darwin" && app.getLoginItemSettings().wasOpenedAtLogin;

if (process.argv.includes("--tracker") || openedAtLogin) {
  const entry = pathToFileURL(
    nodePath.join(app.getAppPath(), "dist-tracker/main.js")
  );

  // Load only the selected runtime so tracker startup cannot acquire dashboard resources.
  // ast-grep-ignore: no-dynamic-import
  await import(/* @vite-ignore */ entry.href);
} else {
  startDashboard();
}
