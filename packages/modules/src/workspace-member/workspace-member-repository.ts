import type { RepositoryError, WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { WorkspaceMemberNotFoundError } from "./workspace-member-errors.ts";
import type { WorkspaceMember } from "./workspace-member.ts";

/** Reads and writes memberships only within the trusted actor's Workspace. */
interface WorkspaceMemberRepositoryShape {
  readonly getById: (
    id: WorkspaceMemberId
  ) => Effect.Effect<
    WorkspaceMember,
    WorkspaceMemberNotFoundError | RepositoryError.Unexpected
  >;
  readonly update: (
    member: WorkspaceMember
  ) => Effect.Effect<
    WorkspaceMember,
    WorkspaceMemberNotFoundError | RepositoryError.Unexpected
  >;
}

export class WorkspaceMemberRepository extends Context.Service<
  WorkspaceMemberRepository,
  WorkspaceMemberRepositoryShape
>()("@recount/workspace-member/WorkspaceMemberRepository") {}
