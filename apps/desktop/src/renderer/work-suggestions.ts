import { ActiveWorkspace } from "@recount/app-ui/host";
import type { WorkSuggestions } from "@recount/app-ui/host";
import { Schema } from "effect";

import { desktopIpc, desktopSignals } from "../ipc/contracts.ts";
import { invokeBridge } from "./invoke-bridge.ts";

export const desktopWorkSuggestions: WorkSuggestions = {
  generate: (request) =>
    invokeBridge(
      async ({ workSuggestions }) => await workSuggestions.generate(request),
      desktopIpc.workSuggestions.generate
    ),
  progress: (runId) =>
    invokeBridge(
      async ({ workSuggestions }) => await workSuggestions.progress({ runId }),
      desktopIpc.workSuggestions.progress
    ),
  cancel: (runId) =>
    invokeBridge(
      async ({ workSuggestions }) => await workSuggestions.cancel({ runId }),
      desktopIpc.workSuggestions.cancel
    ),
  listForDay: (dayRange) =>
    invokeBridge(
      async ({ workSuggestions }) => await workSuggestions.listForDay(dayRange),
      desktopIpc.workSuggestions.listForDay
    ),
  recordDecision: (dayRange, decision) =>
    invokeBridge(
      async ({ workSuggestions }) =>
        await workSuggestions.recordDecision({ dayRange, decision }),
      desktopIpc.workSuggestions.recordDecision
    ),
  onDayChanged: (listener) => {
    const bridge = globalThis.window?.recount;

    if (!bridge) {
      throw new Error("The preload bridge is missing.");
    }

    return bridge.signals.subscribe(desktopSignals.dayChanged, listener);
  },
  getSettings: invokeBridge(
    async ({ workSuggestions }) => await workSuggestions.getSettings(),
    desktopIpc.workSuggestions.getSettings
  ),
  setSettings: (settings) =>
    invokeBridge(
      async ({ workSuggestions }) =>
        await workSuggestions.setSettings(settings),
      desktopIpc.workSuggestions.setSettings
    ),
  setActiveWorkspace: (workspace) =>
    invokeBridge(
      async ({ workSuggestions }) =>
        await workSuggestions.setActiveWorkspace(
          Schema.encodeSync(ActiveWorkspace)(workspace)
        ),
      desktopIpc.workSuggestions.setActiveWorkspace
    ),
  takeDayToOpen: invokeBridge(
    async ({ workSuggestions }) => await workSuggestions.takeDayToOpen(),
    desktopIpc.workSuggestions.takeDayToOpen
  ),
  onDayToOpen: (listener) => {
    const bridge = globalThis.window?.recount;

    if (!bridge) {
      throw new Error("The preload bridge is missing.");
    }

    return bridge.signals.subscribe(desktopSignals.dayToOpen, listener);
  },
};
