import { app } from "electron";

const openedAtLoginArgument = "--opened-at-login";

/** Windows passes these to login launches; macOS ignores them and reports wasOpenedAtLogin instead. */
export const loginItemArguments = [openedAtLoginArgument];

/** Login launches start in the menu bar without opening the dashboard. */
export const isOpenedAtLogin = () =>
  process.argv.includes(openedAtLoginArgument) ||
  (process.platform === "darwin" &&
    app.getLoginItemSettings().wasOpenedAtLogin);
