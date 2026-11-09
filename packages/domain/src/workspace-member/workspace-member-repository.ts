import { Context } from "effect";
import type { Effect } from "effect";

import type { WorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberRepositoryShape {
  readonly getActingMember: Effect.Effect<WorkspaceMember>;
  readonly update: (member: WorkspaceMember) => Effect.Effect<WorkspaceMember>;
}

/** Reads and writes memberships only within the trusted actor's Workspace. */
export class WorkspaceMemberRepository extends Context.Service<
  WorkspaceMemberRepository,
  WorkspaceMemberRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberRepository") {}
