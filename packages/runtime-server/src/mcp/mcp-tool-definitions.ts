import { hasPermission } from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";
import { Option, Record } from "effect";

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

export type McpTool =
  (typeof mcpToolDefinitions)[keyof typeof mcpToolDefinitions];

export const getVisibleMcpTool = (name: string, role: WorkspaceRole) =>
  Record.get<string, McpTool>(mcpToolDefinitions, name).pipe(
    Option.filter((tool) =>
      tool.permissions.every((permission) => hasPermission(role, permission))
    )
  );
