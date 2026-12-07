import { ActivityRpcs } from "./activity.ts";
import { BillingRpcs } from "./billing.ts";
import { BudgetRpcs } from "./budget.ts";
import { ClientRpcs } from "./client.ts";
import { FileRpcs } from "./file.ts";
import { IdentityRpcs } from "./identity.ts";
import { ImportQueryRpcs, ImportServerOnlyCommandRpcs } from "./import.ts";
import {
  IntegrationQueryRpcs,
  IntegrationServerOnlyCommandRpcs,
} from "./integration.ts";
import {
  OauthGrantRpcMiddleware,
  RpcErrorBoundaryMiddleware,
} from "./middleware.ts";
import { ProjectRpcs } from "./project.ts";
import { SpendRpcs } from "./spend.ts";
import { SupportRpcs } from "./support.ts";
import { SyncRpcs } from "./sync.ts";
import { TimeEntryRpcs } from "./time-entry.ts";
import {
  WorkspaceInvitationManagementQueryRpcs,
  WorkspaceInvitationManagementServerOnlyCommandRpcs,
} from "./workspace-invitation-management.ts";
import { WorkspaceInvitationPublicRpcs } from "./workspace-invitation-public.ts";
import { WorkspaceInvitationRecipientRpcs } from "./workspace-invitation-recipient.ts";
import {
  WorkspaceMemberQueryRpcs,
  WorkspaceMemberServerOnlyCommandRpcs,
} from "./workspace-member.ts";
import { WorkspaceRpcs } from "./workspace.ts";

const RawQueryRpcs = ClientRpcs.merge(
  ActivityRpcs,
  BillingRpcs,
  ProjectRpcs,
  BudgetRpcs,
  SpendRpcs,
  ImportQueryRpcs,
  IntegrationQueryRpcs,
  SupportRpcs,
  TimeEntryRpcs,
  IdentityRpcs,
  WorkspaceRpcs,
  WorkspaceMemberQueryRpcs,
  WorkspaceInvitationManagementQueryRpcs,
  WorkspaceInvitationPublicRpcs,
  WorkspaceInvitationRecipientRpcs
);

const RawServerOnlyCommandRpcs = FileRpcs.merge(
  ImportServerOnlyCommandRpcs,
  IntegrationServerOnlyCommandRpcs,
  WorkspaceMemberServerOnlyCommandRpcs,
  WorkspaceInvitationManagementServerOnlyCommandRpcs
);

export class QueryRpcs extends RawQueryRpcs.middleware(
  RpcErrorBoundaryMiddleware
) {}

export class ServerOnlyCommandRpcs extends RawServerOnlyCommandRpcs.middleware(
  RpcErrorBoundaryMiddleware
) {}

export class SyncClientRpcs extends SyncRpcs.middleware(
  RpcErrorBoundaryMiddleware
) {}

const RawAppRpcs = RawQueryRpcs.merge(RawServerOnlyCommandRpcs, SyncRpcs);

/** Every RPC served on `/rpc`. Kept at the server edge so clients stay split by lane. */
export class AppRpcs extends RawAppRpcs.middleware(
  RpcErrorBoundaryMiddleware
) {}

/** Every RPC served on `/rpc/mcp`, the server's door for OAuth grants. `OauthGrantRpcMiddleware` runs before the middleware of each group. */
export class McpRpcs extends RawAppRpcs.middleware(
  OauthGrantRpcMiddleware
).middleware(RpcErrorBoundaryMiddleware) {}
