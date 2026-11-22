import type { WorkSuggestions } from "@recount/app-ui/host";

import { desktopIpc, desktopSignals } from "../ipc/contracts.ts";
import { invokeBridge, subscribeToSignal } from "./invoke-bridge.ts";

const { workSuggestions } = desktopIpc;

export const desktopWorkSuggestions = {
  generate: (request) => invokeBridge(workSuggestions.generate, request),
  progress: (runId) => invokeBridge(workSuggestions.progress, { runId }),
  cancel: (runId) => invokeBridge(workSuggestions.cancel, { runId }),
  listForDay: (dayRange) => invokeBridge(workSuggestions.listForDay, dayRange),
  recordDecision: (dayRange, decision) =>
    invokeBridge(workSuggestions.recordDecision, { dayRange, decision }),
  onDayChanged: (listener) =>
    subscribeToSignal(desktopSignals.dayChanged, listener),
} satisfies WorkSuggestions;
