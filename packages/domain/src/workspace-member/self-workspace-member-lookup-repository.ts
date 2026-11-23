import type { WorkspaceId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { WorkspaceMember } from "./workspace-member.ts";

interface SelfWorkspaceMemberLookupRepositoryShape {
  /** The acting User's own Workspace Member, for flows that run before the User has Workspace access, such as accepting an invitation. */
  readonly findByWorkspace: (
    workspaceId: WorkspaceId
  ) => Effect.Effect<Option.Option<WorkspaceMember>>;
}

export class SelfWorkspaceMemberLookupRepository extends Context.Service<
  SelfWorkspaceMemberLookupRepository,
  SelfWorkspaceMemberLookupRepositoryShape
>()("@recount/domain/workspace-member/SelfWorkspaceMemberLookupRepository") {}
