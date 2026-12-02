import type { WorkspacePermission } from "@recount/kernel";

export const workspacePagePermissions = {
  projects: "manageProjects",
  clients: "manageClients",
  activities: "manageActivities",
  spend: "manageBilling",
  workspaceSettings: "manageWorkspace",
  membersSettings: "manageWorkspaceMembers",
  billingSettings: "manageBilling",
  integrationsSettings: "manageIntegrations",
  importsSettings: "manageImports",
} as const satisfies Record<string, WorkspacePermission>;
