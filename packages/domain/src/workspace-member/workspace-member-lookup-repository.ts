import type { EmailAddress, UserId, WorkspaceId } from "@recount/kernel";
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
}

/** Command-side lookups. Callers authorize the explicit Workspace scope. */
export class WorkspaceMemberLookupRepository extends Context.Service<
  WorkspaceMemberLookupRepository,
  WorkspaceMemberLookupRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberLookupRepository") {}
