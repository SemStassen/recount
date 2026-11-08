import { Context } from "effect";
import type { Effect } from "effect";

import type { ActiveWorkspaceMember } from "./workspace-member.ts";

/** Reads and writes memberships only within the trusted actor's Workspace. */
interface WorkspaceMemberRepositoryShape {
  readonly getActingMember: Effect.Effect<ActiveWorkspaceMember>;
  readonly update: (
    member: ActiveWorkspaceMember
  ) => Effect.Effect<ActiveWorkspaceMember>;
}

export class WorkspaceMemberRepository extends Context.Service<
  WorkspaceMemberRepository,
  WorkspaceMemberRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberRepository") {}
