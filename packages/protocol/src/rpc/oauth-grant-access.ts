import type { SyncCommandTag } from "@recount/domain/command";
import {
  CreateTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import type {
  WorkspaceCommandSchema,
  WorkspacePermission,
} from "@recount/kernel";
import { Option } from "effect";
import type { Rpc, RpcGroup } from "effect/rpc";

import type { QueryRpcs } from "./index.ts";

type QueryRpcTag = Rpc.Tag<RpcGroup.Rpcs<typeof QueryRpcs>>;

const queryRpcPermissions: ReadonlyMap<
  string,
  ReadonlyArray<WorkspacePermission>
> = new Map(
  Object.entries({
    "workspace-member/get-self": [],
    "project/list": ["project:read"],
    "client/list": ["client:read"],
    "activity/list": ["activity:read"],
    "workspace-member/list": ["workspace-member:read"],
    "time-entry/list": ["time-entry:read-own"],
    "spend/list": ["spend:read", "billing:read"],
    "budget/list-project-burns": ["budget:read", "billing:read", "spend:read"],
  } satisfies Partial<Record<QueryRpcTag, ReadonlyArray<WorkspacePermission>>>)
);

const syncCommands: ReadonlyMap<string, WorkspaceCommandSchema> = new Map(
  Object.entries({
    [CreateTimeEntryCommand.tag]: CreateTimeEntryCommand,
    [UpdateTimeEntryCommand.tag]: UpdateTimeEntryCommand,
  } satisfies Partial<Record<SyncCommandTag, WorkspaceCommandSchema>>)
);

/** The permissions that an OAuth grant needs to call a Query RPC. None means that a grant may not call it, and the server's `mcp` door refuses it. */
export const oauthGrantQueryRpcPermissions = (tag: string) =>
  Option.fromNullishOr(queryRpcPermissions.get(tag));

/** The Sync Command that an OAuth grant may push. None means that a grant may not push it, and the server's `mcp` door refuses the push. */
export const oauthGrantSyncCommand = (tag: string) =>
  Option.fromNullishOr(syncCommands.get(tag));
