import type {
  EmailAddress,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type {
  ActiveWorkspaceMember,
  WorkspaceMember,
} from "./workspace-member.ts";

interface WorkspaceMemberLookupRepositoryShape {
  /** Members whose User's email or any Workspace Member Link email matches, oldest first. */
  readonly listByEmail: (params: {
    workspaceId: WorkspaceId;
    email: EmailAddress;
  }) => Effect.Effect<ReadonlyArray<WorkspaceMember>>;
  readonly findByUser: (params: {
    workspaceId: WorkspaceId;
    userId: UserId;
  }) => Effect.Effect<Option.Option<ActiveWorkspaceMember>>;
  /** Locks the row until the transaction ends, so a concurrent claim waits and then reads it again. */
  readonly getById: (params: {
    workspaceId: WorkspaceId;
    workspaceMemberId: WorkspaceMemberId;
  }) => Effect.Effect<WorkspaceMember>;
}

/** Command-side lookups. Callers authorize the explicit Workspace scope. */
export class WorkspaceMemberLookupRepository extends Context.Service<
  WorkspaceMemberLookupRepository,
  WorkspaceMemberLookupRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberLookupRepository") {}
