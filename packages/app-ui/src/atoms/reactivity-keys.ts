import type { WorkspaceId } from "@recount/kernel";

export const workspacesReactivityKeys = () => ["workspaces"];

export const userPreferencesReactivityKeys = () => ["user-preferences"];

const workspaceData = [
  "activities",
  "billing",
  "clients",
  "integrations",
  "invitations",
  "members",
  "projects",
  "spends",
  "timeEntries",
] as const;

export const noReactivityKeys = (): ReadonlyArray<string> => [];

type WorkspaceData = (typeof workspaceData)[number];

export const workspaceReactivityKeys =
  (...data: ReadonlyArray<WorkspaceData>) =>
  (workspaceId: WorkspaceId) =>
    data.map((kind) => `workspace:${workspaceId}:${kind}`);

/**
 * Keys for all data of a Workspace. The server decides which data a Command changes, so a
 * Command refreshes all of it. Only mounted queries read again.
 */
export const allWorkspaceReactivityKeys = (workspaceId: WorkspaceId) => [
  ...workspaceReactivityKeys(...workspaceData)(workspaceId),
  ...workspacesReactivityKeys(),
];
