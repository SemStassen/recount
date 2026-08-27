import type { RepositoryError, WorkspaceId } from "@recount/kernel";
import type { Effect } from "effect";
import { Context } from "effect";

import type { WorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberRepositoryShape {
  readonly insert: (params: {
    workspaceId: WorkspaceId;
    workspaceMember: WorkspaceMember;
  }) => Effect.Effect<WorkspaceMember, RepositoryError.Unexpected>;
}

export class WorkspaceMemberRepository extends Context.Service<
  WorkspaceMemberRepository,
  WorkspaceMemberRepositoryShape
>()("@recount/workspace-member/WorkspaceMemberRepository") {}
