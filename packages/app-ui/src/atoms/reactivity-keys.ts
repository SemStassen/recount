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
  "timeTracking",
] as const;

type WorkspaceData = (typeof workspaceData)[number];

/**
 * Keys for one kind of Workspace data. A query registers the key for what it reads. A mutation
 * invalidates the keys for everything it changes.
 */
export const workspaceReactivityKeys =
  (...data: ReadonlyArray<WorkspaceData>) =>
  (workspaceId: WorkspaceId) =>
    data.map((kind) => `workspace:${workspaceId}:${kind}`);

/**
 * Keys for all data of a Workspace. The server decides which tables a Command changes, for
 * example when a delete removes the Hourly Rates of a Project, so a Command refreshes them all.
 * Only mounted queries read again.
 */
export const allWorkspaceReactivityKeys = (workspaceId: WorkspaceId) => [
  ...workspaceReactivityKeys(...workspaceData)(workspaceId),
  ...workspacesReactivityKeys(),
];
