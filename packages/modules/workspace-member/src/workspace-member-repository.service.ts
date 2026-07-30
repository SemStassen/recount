import type { RepositoryError } from "@recount/kernel";
import type { Effect } from "effect";
import { Context } from "effect";

import type { WorkspaceMember } from "./workspace-member.entity";

interface WorkspaceMemberRepositoryShape {
  readonly insert: (
    workspaceMember: typeof WorkspaceMember.entity.Type
  ) => Effect.Effect<
    typeof WorkspaceMember.entity.Type,
    RepositoryError.Unexpected
  >;
}

export class WorkspaceMemberRepository extends Context.Service<
  WorkspaceMemberRepository,
  WorkspaceMemberRepositoryShape
>()("@recount/workspace-member/WorkspaceMemberRepository") {}
