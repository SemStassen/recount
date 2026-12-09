import { hasPermission } from "@recount/kernel";
import type {
  OauthScope,
  WorkspacePermission,
  WorkspaceRole,
} from "@recount/kernel";

import { activityTools } from "./tools/activity.ts";
import { billingTools } from "./tools/billing.ts";
import { budgetTools } from "./tools/budget.ts";
import { clientTools } from "./tools/client.ts";
import { projectTools } from "./tools/project.ts";
import { spendTools } from "./tools/spend.ts";
import { timeEntryTools } from "./tools/time-entry.ts";
import { workspaceMemberTools } from "./tools/workspace-member.ts";

export const mcpToolDefinitions = {
  ...timeEntryTools,
  ...projectTools,
  ...clientTools,
  ...activityTools,
  ...billingTools,
  ...budgetTools,
  ...spendTools,
  ...workspaceMemberTools,
};

const mcpToolAccessByName: ReadonlyMap<
  string,
  {
    readonly scope: OauthScope;
    readonly permissions: ReadonlyArray<WorkspacePermission>;
  }
> = new Map(
  Object.values(mcpToolDefinitions).map(({ name, scope, permissions }) => [
    name,
    { scope, permissions },
  ])
);

export const isMcpToolVisible = (name: string, role: WorkspaceRole): boolean =>
  mcpToolAccessByName
    .get(name)
    ?.permissions.every((permission) => hasPermission(role, permission)) ??
  false;

export const mcpToolScope = (name: string): OauthScope | undefined =>
  mcpToolAccessByName.get(name)?.scope;
