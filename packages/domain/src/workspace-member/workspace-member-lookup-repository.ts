import type { EmailAddress, UserId, WorkspaceId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { WorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberLookupRepositoryShape {
  readonly findByEmail: (params: {
    workspaceId: WorkspaceId;
    email: EmailAddress;
  }) => Effect.Effect<Option.Option<WorkspaceMember>>;
  readonly findByUser: (params: {
    workspaceId: WorkspaceId;
    userId: UserId;
  }) => Effect.Effect<Option.Option<WorkspaceMember>>;
}

/** Command-side lookups. Callers authorize the explicit Workspace scope. */
export class WorkspaceMemberLookupRepository extends Context.Service<
  WorkspaceMemberLookupRepository,
  WorkspaceMemberLookupRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberLookupRepository") {}
