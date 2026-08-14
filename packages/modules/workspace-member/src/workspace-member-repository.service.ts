import type { RepositoryError } from "@recount/kernel";
import type { Effect } from "effect";
import { Context } from "effect";

import type { WorkspaceMember } from "./workspace-member.entity.ts";

interface WorkspaceMemberRepositoryShape {
  readonly insert: (
    workspaceMember: WorkspaceMember
  ) => Effect.Effect<WorkspaceMember, RepositoryError.Unexpected>;
}

export class WorkspaceMemberRepository extends Context.Service<
  WorkspaceMemberRepository,
  WorkspaceMemberRepositoryShape
>()("@recount/workspace-member/WorkspaceMemberRepository") {}
