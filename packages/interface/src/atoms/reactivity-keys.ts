import type { WorkspaceId } from "@recount/kernel";

export const workspacesReactivityKeys = () => ["workspaces"];

export const workspaceReactivityKeys = (workspaceId: WorkspaceId) => [
  `workspace:${workspaceId}`,
];

export const timeTrackingReactivityKeys = (workspaceId: WorkspaceId) => [
  `workspace:${workspaceId}:timeTracking`,
];
