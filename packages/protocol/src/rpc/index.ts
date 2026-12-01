import type {
  CommandEnvelopeOf,
  ServerOnlyCommands,
} from "@recount/domain/command";
import type { Effect } from "effect";
import type { Headers } from "effect/http";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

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

type ServerOnlyCommandRpc = RpcGroup.Rpcs<typeof ServerOnlyCommandRpcs>;

type ServerOnlyCommandRpcsByTag = Rpc.ByTag<ServerOnlyCommandRpc>;

type ServerOnlyCommandTag = ServerOnlyCommandRpc["_tag"];

export interface ServerOnlyCommandRpcOptions {
  readonly headers: Headers.Input;
}

export type ServerOnlyCommandRpcCalls = {
  readonly [Tag in ServerOnlyCommandTag]: (
    envelope: CommandEnvelopeOf<ServerOnlyCommands[Tag]["Type"]>,
    options: ServerOnlyCommandRpcOptions
  ) => Effect.Effect<
    Rpc.Success<ServerOnlyCommandRpcsByTag[Tag]>,
    Rpc.Error<ServerOnlyCommandRpcsByTag[Tag]> | RpcClientError.RpcClientError
  >;
};

export class SyncClientRpcs extends SyncRpcs.middleware(
  RpcErrorBoundaryMiddleware
) {}

/** Every RPC served on `/rpc`. Kept at the server edge so clients stay split by lane. */
export class AppRpcs extends RawQueryRpcs.merge(
  RawServerOnlyCommandRpcs,
  SyncRpcs
).middleware(RpcErrorBoundaryMiddleware) {}
