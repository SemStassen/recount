import type {
  RepositoryError,
  SessionId,
  UserId,
  WorkspaceId,
} from "@recount/kernel";
import type { Effect } from "effect";
import { Context } from "effect";

interface SessionRepositoryShape {
  readonly setLastActiveWorkspace: (params: {
    id: SessionId;
    userId: UserId;
    workspaceId: WorkspaceId;
  }) => Effect.Effect<void, RepositoryError.Unexpected>;
}

export class SessionRepository extends Context.Service<
  SessionRepository,
  SessionRepositoryShape
>()("@recount/identity/SessionRepository") {}
