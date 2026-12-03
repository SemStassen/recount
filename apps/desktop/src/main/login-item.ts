import { app } from "electron";

const openedAtLoginArgument = "--opened-at-login";

/** Windows passes these to login launches; macOS ignores them and reports wasOpenedAtLogin instead. */
const loginItemArguments = [openedAtLoginArgument];

export const canStartAtLogin =
  process.platform === "darwin" || process.platform === "win32";

export const isOpenedAtLogin = () =>
  process.argv.includes(openedAtLoginArgument) ||
  (process.platform === "darwin" &&
    app.getLoginItemSettings().wasOpenedAtLogin);

export const isStartAtLoginEnabled = () =>
  app.getLoginItemSettings({ args: loginItemArguments }).openAtLogin;

export const setStartAtLogin = (isEnabled: boolean) => {
  app.setLoginItemSettings({
    openAtLogin: isEnabled,
    args: loginItemArguments,
  });
};
