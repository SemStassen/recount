import { app } from "electron";

import { startDesktop } from "./desktop/start.ts";
import { startTracker } from "./tracker/start.ts";

// Select the process role before either runtime acquires its own singleton lock.
const openedAtLogin =
  process.platform === "darwin" && app.getLoginItemSettings().wasOpenedAtLogin;

if (process.argv.includes("--tracker") || openedAtLogin) {
  await startTracker();
} else {
  startDesktop();
}
