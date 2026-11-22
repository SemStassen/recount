import type { DailyReview } from "@recount/app-ui/host";

import { desktopIpc, desktopSignals } from "../ipc/contracts.ts";
import { invokeBridge, subscribeToSignal } from "./invoke-bridge.ts";

const { dailyReview } = desktopIpc;

export const desktopDailyReview = {
  getSettings: invokeBridge(dailyReview.getSettings),
  setSettings: (settings) => invokeBridge(dailyReview.setSettings, settings),
  setActiveWorkspace: (workspace) =>
    invokeBridge(dailyReview.setActiveWorkspace, workspace),
  takeDayToOpen: invokeBridge(dailyReview.takeDayToOpen),
  onDayToOpen: (listener) =>
    subscribeToSignal(desktopSignals.dayToOpen, listener),
} satisfies DailyReview;
