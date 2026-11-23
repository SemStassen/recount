import { Layer } from "effect";

import { WorkspaceInvitationRecipientQueries } from "#capabilities/workspace-invitation";

import { activityRpcHandlersLayer } from "./activity.ts";
import { billingRpcHandlersLayer } from "./billing.ts";
import { budgetRpcHandlersLayer } from "./budget.ts";
import { clientRpcHandlersLayer } from "./client.ts";
import { fileRpcHandlersLayer } from "./file.ts";
import { importRpcHandlersLayer } from "./import.ts";
import { integrationRpcHandlersLayer } from "./integration.ts";
import { errorBoundaryRpcMiddlewareLayer } from "./middleware/error-boundary.ts";
import { workspaceRpcMiddlewareLayer } from "./middleware/workspace.ts";
import { projectRpcHandlersLayer } from "./project.ts";
import { spendRpcHandlersLayer } from "./spend.ts";
import { supportRpcHandlersLayer } from "./support.ts";
import { syncRpcHandlersLayer } from "./sync.ts";
import { timeEntryRpcHandlersLayer } from "./time-entry.ts";
import { userPreferencesRpcHandlersLayer } from "./user-preferences.ts";
import { workspaceInvitationManagementRpcHandlersLayer } from "./workspace-invitation-management.ts";
import { workspaceInvitationPublicRpcHandlersLayer } from "./workspace-invitation-public.ts";
import { workspaceInvitationRecipientRpcHandlersLayer } from "./workspace-invitation-recipient.ts";
import { workspaceMemberRpcHandlersLayer } from "./workspace-member.ts";
import { workspaceRpcHandlersLayer } from "./workspace.ts";

/** Every AppRpcs handler with the middleware they share, except the session middleware: `serverHttpLayer` adds Better Auth's, tests add a fixed user. */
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
  userPreferencesRpcHandlersLayer,
  workspaceRpcHandlersLayer,
  workspaceMemberRpcHandlersLayer,
  workspaceInvitationManagementRpcHandlersLayer,
  workspaceInvitationRecipientRpcHandlersLayer,
  workspaceInvitationPublicRpcHandlersLayer.pipe(
    Layer.provide(WorkspaceInvitationRecipientQueries.layer)
  ),
  errorBoundaryRpcMiddlewareLayer,
  workspaceRpcMiddlewareLayer
);
