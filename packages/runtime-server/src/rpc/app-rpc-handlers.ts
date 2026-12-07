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
import { sessionRpcMiddlewareLayer } from "./middleware/session.ts";
import { workspaceRpcMiddlewareLayer } from "./middleware/workspace.ts";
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

/** Every AppRpcs handler with its middleware. The middleware authenticates through `SessionAuthentication`. `serverHttpLayer` provides the Better Auth implementation, and tests provide a fixed user. */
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
  errorBoundaryRpcMiddlewareLayer,
  sessionRpcMiddlewareLayer,
  workspaceRpcMiddlewareLayer
);
