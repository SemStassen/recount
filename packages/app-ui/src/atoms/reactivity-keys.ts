import type { WorkspaceId } from "@recount/kernel";

export const workspacesReactivityKeys = () => ["workspaces"];

export const userPreferencesReactivityKeys = () => ["user-preferences"];

type WorkspaceData =
  | "activities"
  | "billing"
  | "clients"
  | "integrations"
  | "invitations"
  | "members"
  | "projects"
  | "timeTracking";

/**
 * Keys for one kind of Workspace data. A query registers the key for what it reads. A mutation
 * invalidates the keys for everything it changes.
 */
export const workspaceReactivityKeys =
  (...data: ReadonlyArray<WorkspaceData>) =>
  (workspaceId: WorkspaceId) =>
    data.map((kind) => `workspace:${workspaceId}:${kind}`);
