import type {
  EmailAddress,
  RepositoryError,
  UserId,
  WorkspaceId,
} from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { WorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberLookupRepositoryShape {
  readonly findByEmail: (params: {
    workspaceId: WorkspaceId;
    email: EmailAddress;
  }) => Effect.Effect<
    Option.Option<WorkspaceMember>,
    RepositoryError.Unexpected
  >;
  readonly findByUser: (params: {
    workspaceId: WorkspaceId;
    userId: UserId;
  }) => Effect.Effect<
    Option.Option<WorkspaceMember>,
    RepositoryError.Unexpected
  >;
}

/** Command-side lookups; callers authorize the explicit Workspace scope. */
export class WorkspaceMemberLookupRepository extends Context.Service<
  WorkspaceMemberLookupRepository,
  WorkspaceMemberLookupRepositoryShape
>()("@recount/workspace-member/WorkspaceMemberLookupRepository") {}
