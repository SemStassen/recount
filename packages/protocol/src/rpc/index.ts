import { ActivityRpcs } from "./activity.ts";
import { BillingRpcs } from "./billing.ts";
import { BudgetRpcs } from "./budget.ts";
import { ClientRpcs } from "./client.ts";
import { FileRpcs } from "./file.ts";
import { IdentityRpcs } from "./identity.ts";
import { ImportServerOnlyCommandRpcs, ImportQueryRpcs } from "./import.ts";
import {
  IntegrationServerOnlyCommandRpcs,
  IntegrationQueryRpcs,
} from "./integration.ts";
import { RpcErrorBoundaryMiddleware } from "./middleware.ts";
import { ProjectRpcs } from "./project.ts";
import { SpendRpcs } from "./spend.ts";
import { SupportRpcs } from "./support.ts";
import { SyncRpcs } from "./sync.ts";
import { TimeEntryRpcs } from "./time-entry.ts";
import {
  WorkspaceInvitationManagementServerOnlyCommandRpcs,
  WorkspaceInvitationManagementQueryRpcs,
} from "./workspace-invitation-management.ts";
import { WorkspaceInvitationPublicRpcs } from "./workspace-invitation-public.ts";
import { WorkspaceInvitationRecipientRpcs } from "./workspace-invitation-recipient.ts";
import {
  WorkspaceMemberServerOnlyCommandRpcs,
  WorkspaceMemberQueryRpcs,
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

/** Every RPC served on `/rpc`. Kept at the server edge so clients stay split by lane. */
export class AppRpcs extends RawQueryRpcs.merge(
  RawServerOnlyCommandRpcs,
  SyncRpcs
).middleware(RpcErrorBoundaryMiddleware) {}
