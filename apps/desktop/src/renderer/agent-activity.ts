import type { AgentActivity } from "@recount/app-ui/host";

import { desktopIpc, desktopSignals } from "../ipc/contracts.ts";
import { invokeBridge, subscribeToSignal } from "./invoke-bridge.ts";

const { agentActivity } = desktopIpc;

export const desktopAgentActivity = {
  getSettings: invokeBridge(agentActivity.getSettings),
  setSettings: (settings) => invokeBridge(agentActivity.setSettings, settings),
  listRepositories: (workspaceId) =>
    invokeBridge(agentActivity.listRepositories, { workspaceId }),
  setRepositoryMapping: (update) =>
    invokeBridge(agentActivity.setRepositoryMapping, update),
  getRangeSummary: (request) =>
    invokeBridge(agentActivity.getRangeSummary, request),
  recordConfirmedSpend: (record) =>
    invokeBridge(agentActivity.recordConfirmedSpend, record),
  releaseConfirmedSpend: (record) =>
    invokeBridge(agentActivity.releaseConfirmedSpend, record),
  onChanged: (listener) =>
    subscribeToSignal(desktopSignals.agentActivityChanged, listener),
} satisfies AgentActivity;
