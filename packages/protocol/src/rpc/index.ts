import { ActivityRpcs } from "./activity.ts";
import { BillingRpcs } from "./billing.ts";
import { BudgetRpcs } from "./budget.ts";
import { ClientRpcs } from "./client.ts";
import { FileRpcs } from "./file.ts";
import { IdentityRpcs } from "./identity.ts";
import { ImportActionRpcs, ImportQueryRpcs } from "./import.ts";
import { IntegrationActionRpcs, IntegrationQueryRpcs } from "./integration.ts";
import { RpcErrorBoundaryMiddleware } from "./middleware.ts";
import { ProjectRpcs } from "./project.ts";
import { SpendRpcs } from "./spend.ts";
import { SupportRpcs } from "./support.ts";
import { SyncRpcs } from "./sync.ts";
import { TimeEntryRpcs } from "./time-entry.ts";
import {
  WorkspaceInvitationManagementActionRpcs,
  WorkspaceInvitationManagementQueryRpcs,
} from "./workspace-invitation-management.ts";
import { WorkspaceInvitationPublicRpcs } from "./workspace-invitation-public.ts";
import { WorkspaceInvitationRecipientRpcs } from "./workspace-invitation-recipient.ts";
import {
  WorkspaceMemberActionRpcs,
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

const RawActionRpcs = FileRpcs.merge(
  ImportActionRpcs,
  IntegrationActionRpcs,
  WorkspaceMemberActionRpcs,
  WorkspaceInvitationManagementActionRpcs
);

/** Every plain RPC that atoms call: reads and User-scoped writes without a Workspace Command. */
export class QueryRpcs extends RawQueryRpcs.middleware(
  RpcErrorBoundaryMiddleware
) {}

/** Every Action RPC that carries a Workspace Command in its envelope. */
export class ActionRpcs extends RawActionRpcs.middleware(
  RpcErrorBoundaryMiddleware
) {}

/** The `sync/push` RPC with the error boundary middleware that clients expect. */
export class SyncClientRpcs extends SyncRpcs.middleware(
  RpcErrorBoundaryMiddleware
) {}

/** Every RPC served on `/rpc`. Kept at the server edge so clients stay split by lane. */
export class AppRpcs extends RawQueryRpcs.merge(
  RawActionRpcs,
  SyncRpcs
).middleware(RpcErrorBoundaryMiddleware) {}
