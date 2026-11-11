import { Context } from "effect";
import type { Effect } from "effect";

import type { ActiveWorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberRepositoryShape {
  readonly getActingWorkspaceMember: Effect.Effect<ActiveWorkspaceMember>;
  readonly update: (
    activeWorkspaceMember: ActiveWorkspaceMember
  ) => Effect.Effect<ActiveWorkspaceMember>;
}

/** Reads and writes memberships only within the trusted actor's Workspace. */
export class WorkspaceMemberRepository extends Context.Service<
  WorkspaceMemberRepository,
  WorkspaceMemberRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberRepository") {}
