import {
  ActiveWorkspace,
  WorkSuggestionDayRange,
  WorkSuggestionRequest,
} from "@recount/app-ui/host";
import type { WorkSuggestions } from "@recount/app-ui/host";
import { Schema } from "effect";

import { desktopIpc, desktopSignals } from "../ipc/contracts.ts";
import { invokeBridge, subscribeToSignal } from "./invoke-bridge.ts";

export const desktopWorkSuggestions: WorkSuggestions = {
  generate: (request) =>
    invokeBridge(
      async ({ workSuggestions }) =>
        await workSuggestions.generate(
          Schema.encodeSync(WorkSuggestionRequest)(request)
        ),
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
      async ({ workSuggestions }) =>
        await workSuggestions.listForDay(
          Schema.encodeSync(WorkSuggestionDayRange)(dayRange)
        ),
      desktopIpc.workSuggestions.listForDay
    ),
  recordDecision: (dayRange, decision) =>
    invokeBridge(
      async ({ workSuggestions }) =>
        await workSuggestions.recordDecision({
          dayRange: Schema.encodeSync(WorkSuggestionDayRange)(dayRange),
          decision,
        }),
      desktopIpc.workSuggestions.recordDecision
    ),
  onDayChanged: (listener) =>
    subscribeToSignal(desktopSignals.dayChanged, listener),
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
  onDayToOpen: (listener) =>
    subscribeToSignal(desktopSignals.dayToOpen, listener),
};
