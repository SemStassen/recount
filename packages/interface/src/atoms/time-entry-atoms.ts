import type { WorkspaceId } from "@recount/kernel";

import { AppRpcClient, voidPayload } from "#/lib/services/rpc-client.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

export const activeTimerReactivityKeys = ["activeTimer"];

export const activeTimerQuery = (workspaceId: WorkspaceId) => {
  const rpc = workspaceRpc(workspaceId);

  return AppRpcClient.query("v1/time-tracking/get-active-timer", voidPayload, {
    headers: rpc.headers,
    reactivityKeys: rpc.reactivityKeys(activeTimerReactivityKeys),
  });
};

export const startTimerMutation = AppRpcClient.mutation(
  "v1/time-tracking/start-timer"
);

export const stopTimerMutation = AppRpcClient.mutation(
  "v1/time-tracking/stop-timer"
);

export const listTimeEntriesQuery = (workspaceId: WorkspaceId) => {
  const rpc = workspaceRpc(workspaceId);

  return AppRpcClient.query("v1/time-tracking/list-time-entries", voidPayload, {
    headers: rpc.headers,
    reactivityKeys: rpc.reactivityKeys([]),
  });
};

export const deleteTimeEntryMutation = AppRpcClient.mutation(
  "v1/time-tracking/delete-time-entry"
);
