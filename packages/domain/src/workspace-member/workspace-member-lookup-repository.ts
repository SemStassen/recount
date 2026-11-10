import type { EmailAddress, WorkspaceId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type {
  ActiveWorkspaceMember,
  ImportedWorkspaceMember,
} from "./workspace-member.ts";

interface WorkspaceMemberLookupRepositoryShape {
  /** Matches by the User's email. */
  readonly findActiveByEmail: (params: {
    workspaceId: WorkspaceId;
    email: EmailAddress;
  }) => Effect.Effect<Option.Option<ActiveWorkspaceMember>>;
  /** Matches by the email on any of its Workspace Member Links. */
  readonly findImportedByEmail: (params: {
    workspaceId: WorkspaceId;
    email: EmailAddress;
  }) => Effect.Effect<Option.Option<ImportedWorkspaceMember>>;
}

/** Command-side lookups. Callers authorize the explicit Workspace scope. */
export class WorkspaceMemberLookupRepository extends Context.Service<
  WorkspaceMemberLookupRepository,
  WorkspaceMemberLookupRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberLookupRepository") {}
