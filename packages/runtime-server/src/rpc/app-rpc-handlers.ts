import { Layer } from "effect";

import { activityRpcHandlersLayer } from "./activity.ts";
import { billingRpcHandlersLayer } from "./billing.ts";
import { budgetRpcHandlersLayer } from "./budget.ts";
import { clientRpcHandlersLayer } from "./client.ts";
import { fileRpcHandlersLayer } from "./file.ts";
import { identityRpcHandlersLayer } from "./identity.ts";
import { importRpcHandlersLayer } from "./import.ts";
import { integrationRpcHandlersLayer } from "./integration.ts";
import { errorBoundaryRpcMiddlewareLayer } from "./middleware/error-boundary.ts";
import { projectRpcHandlersLayer } from "./project.ts";
import { spendRpcHandlersLayer } from "./spend.ts";
import { supportRpcHandlersLayer } from "./support.ts";
import { syncRpcHandlersLayer } from "./sync.ts";
import { timeEntryRpcHandlersLayer } from "./time-entry.ts";
import { workspaceInvitationManagementRpcHandlersLayer } from "./workspace-invitation-management.ts";
import { workspaceInvitationPublicRpcHandlersLayer } from "./workspace-invitation-public.ts";
import { workspaceInvitationRecipientRpcHandlersLayer } from "./workspace-invitation-recipient.ts";
import { workspaceMemberRpcHandlersLayer } from "./workspace-member.ts";
import { workspaceRpcHandlersLayer } from "./workspace.ts";

/** Every AppRpcs handler and the error boundary. Both doors serve these handlers. Each door adds its own authentication: `#rpc/app-door` or `#rpc/mcp-door`. */
export const appRpcHandlersLayer = Layer.mergeAll(
  activityRpcHandlersLayer,
  billingRpcHandlersLayer,
  budgetRpcHandlersLayer,
  clientRpcHandlersLayer,
  fileRpcHandlersLayer,
  importRpcHandlersLayer,
  integrationRpcHandlersLayer,
  projectRpcHandlersLayer,
  spendRpcHandlersLayer,
  supportRpcHandlersLayer,
  syncRpcHandlersLayer,
  timeEntryRpcHandlersLayer,
  identityRpcHandlersLayer,
  workspaceRpcHandlersLayer,
  workspaceMemberRpcHandlersLayer,
  workspaceInvitationManagementRpcHandlersLayer,
  workspaceInvitationRecipientRpcHandlersLayer,
  workspaceInvitationPublicRpcHandlersLayer,
  errorBoundaryRpcMiddlewareLayer
);
