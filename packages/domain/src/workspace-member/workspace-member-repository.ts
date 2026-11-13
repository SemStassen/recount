import type { WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { WorkspaceMemberNotFoundError } from "./workspace-member-errors.ts";
import type {
  ActiveWorkspaceMember,
  WorkspaceMember,
} from "./workspace-member.ts";

interface WorkspaceMemberRepositoryShape {
  readonly getActingWorkspaceMember: Effect.Effect<ActiveWorkspaceMember>;
  readonly getById: (
    workspaceMemberId: WorkspaceMemberId
  ) => Effect.Effect<WorkspaceMember, WorkspaceMemberNotFoundError>;
  readonly listActive: Effect.Effect<ReadonlyArray<ActiveWorkspaceMember>>;
  readonly update: <Member extends WorkspaceMember>(
    workspaceMember: Member
  ) => Effect.Effect<Member>;
}

/** Reads and writes the Members of the trusted actor's Workspace only. */
export class WorkspaceMemberRepository extends Context.Service<
  WorkspaceMemberRepository,
  WorkspaceMemberRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberRepository") {}
