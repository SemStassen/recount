import type { WorkspaceId } from "@recount/kernel";

import { AppRpcClient, voidPayload } from "#/lib/services/rpc-client.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

import { workspaceRpcMutation } from "./workspace-rpc-mutation.ts";

const activeTimerReactivityKeys = ["activeTimer"];

export const activeTimerQuery = (workspaceId: WorkspaceId) => {
  const rpc = workspaceRpc(workspaceId);

  return AppRpcClient.query("v1/time-tracking/get-active-timer", voidPayload, {
    headers: rpc.headers,
    reactivityKeys: rpc.reactivityKeys(activeTimerReactivityKeys),
  });
};

export const startTimerMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/time-tracking/start-timer"),
  activeTimerReactivityKeys
);

export const stopTimerMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/time-tracking/stop-timer"),
  activeTimerReactivityKeys
);

export const listTimeEntriesQuery = (workspaceId: WorkspaceId) => {
  const rpc = workspaceRpc(workspaceId);

  return AppRpcClient.query("v1/time-tracking/list-time-entries", voidPayload, {
    headers: rpc.headers,
    reactivityKeys: rpc.reactivityKeys([]),
  });
};

export const deleteTimeEntryMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/time-tracking/delete-time-entry")
);
