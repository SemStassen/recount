import type {
  EmailAddress,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { WorkspaceMemberNotFoundError } from "./workspace-member-errors.ts";
import type { WorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberLookupRepositoryShape {
  readonly getById: (params: {
    workspaceId: WorkspaceId;
    workspaceMemberId: WorkspaceMemberId;
  }) => Effect.Effect<WorkspaceMember, WorkspaceMemberNotFoundError>;
  /** Members whose User's email matches, and Inactive Workspace Members without a User whose link email matches. Oldest first. */
  readonly listByEmail: (params: {
    workspaceId: WorkspaceId;
    email: EmailAddress;
  }) => Effect.Effect<ReadonlyArray<WorkspaceMember>>;
  readonly findByUser: (params: {
    workspaceId: WorkspaceId;
    userId: UserId;
  }) => Effect.Effect<Option.Option<WorkspaceMember>>;
  /** None for a Workspace Member without a User. */
  readonly findUserEmail: (params: {
    workspaceId: WorkspaceId;
    workspaceMemberId: WorkspaceMemberId;
  }) => Effect.Effect<Option.Option<EmailAddress>>;
}

/** Command-side lookups. Callers authorize the explicit Workspace scope. */
export class WorkspaceMemberLookupRepository extends Context.Service<
  WorkspaceMemberLookupRepository,
  WorkspaceMemberLookupRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberLookupRepository") {}
