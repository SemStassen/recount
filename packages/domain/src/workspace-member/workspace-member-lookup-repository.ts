import type { EmailAddress, WorkspaceId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { WorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberLookupRepositoryShape {
  /** Matches an Active Member by its User's email and an Imported Member by the email on its Workspace Member Link. An Active Member wins when both match. */
  readonly findByEmail: (params: {
    workspaceId: WorkspaceId;
    email: EmailAddress;
  }) => Effect.Effect<Option.Option<WorkspaceMember>>;
}

/** Command-side lookups. Callers authorize the explicit Workspace scope. */
export class WorkspaceMemberLookupRepository extends Context.Service<
  WorkspaceMemberLookupRepository,
  WorkspaceMemberLookupRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberLookupRepository") {}
