import { SelfWorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { UserActor, WorkspaceAccessDeniedError } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { SessionRepository } from "./session-repository.ts";

interface SessionOperationsShape {
  readonly setLastActiveWorkspace: (
    workspaceId: WorkspaceId
  ) => Effect.Effect<void, WorkspaceAccessDeniedError>;
}

export class SessionOperations extends Context.Service<
  SessionOperations,
  SessionOperationsShape
>()("@recount/runtime-server/identity/SessionOperations") {
  static readonly layer = Layer.effect(
    SessionOperations,
    Effect.gen(function* () {
      const userActor = yield* UserActor;

      const selfWorkspaceMemberLookupRepository =
        yield* SelfWorkspaceMemberLookupRepository;

      const sessionRepository = yield* SessionRepository;

      return SessionOperations.of({
        setLastActiveWorkspace: Effect.fn(
          "SessionOperations.setLastActiveWorkspace"
        )(function* (workspaceId) {
          const maybeWorkspaceMember =
            yield* selfWorkspaceMemberLookupRepository.findByWorkspace(
              workspaceId
            );

          if (
            !Option.exists(
              maybeWorkspaceMember,
              (workspaceMember) => workspaceMember.status === "active"
            )
          ) {
            return yield* new WorkspaceAccessDeniedError({ workspaceId });
          }

          return yield* sessionRepository.updateLastActiveWorkspace({
            id: userActor.sessionId,
            userId: userActor.userId,
            workspaceId,
          });
        }),
      });
    })
  );
}
