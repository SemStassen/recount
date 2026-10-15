import type { WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { WorkspaceMemberNotFoundError } from "./workspace-member-errors.ts";
import type { WorkspaceMember } from "./workspace-member.ts";

/** Reads and writes memberships only within the trusted actor's Workspace. */
interface WorkspaceMemberRepositoryShape {
  readonly getById: (
    id: WorkspaceMemberId
  ) => Effect.Effect<WorkspaceMember, WorkspaceMemberNotFoundError>;
  readonly update: (
    member: WorkspaceMember
  ) => Effect.Effect<WorkspaceMember, WorkspaceMemberNotFoundError>;
}

export class WorkspaceMemberRepository extends Context.Service<
  WorkspaceMemberRepository,
  WorkspaceMemberRepositoryShape
>()("@recount/workspace-member/WorkspaceMemberRepository") {}
