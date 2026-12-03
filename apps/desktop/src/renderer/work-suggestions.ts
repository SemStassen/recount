import type { WorkSuggestions } from "@recount/app-ui/host";

import { desktopIpc, desktopSignals } from "../ipc/contracts.ts";
import { invokeBridge, subscribeToSignal } from "./invoke-bridge.ts";

const { workSuggestions } = desktopIpc;

export const desktopWorkSuggestions = {
  generate: (request) => invokeBridge(workSuggestions.generate, request),
  getProgress: (runId) => invokeBridge(workSuggestions.getProgress, { runId }),
  cancel: (runId) => invokeBridge(workSuggestions.cancel, { runId }),
  getDay: (dayRange) => invokeBridge(workSuggestions.getDay, dayRange),
  recordDecision: (dayRange, decision) =>
    invokeBridge(workSuggestions.recordDecision, { dayRange, decision }),
  onChanged: (listener) =>
    subscribeToSignal(desktopSignals.suggestionsChanged, listener),
} satisfies WorkSuggestions;
