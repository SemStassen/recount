import type { RepositoryError, WorkspaceId, UserId } from "@recount/kernel";
import type { Option } from "effect";
import { Effect, Context, Layer } from "effect";

import { WorkspaceRepository } from "./workspace-repository.ts";
import type { Workspace } from "./workspace.ts";

interface WorkspaceQueriesShape {
  readonly findByIdForUser: (params: {
    workspaceId: WorkspaceId;
    userId: UserId;
  }) => Effect.Effect<Option.Option<Workspace>, RepositoryError.Unexpected>;
}

export class WorkspaceQueries extends Context.Service<
  WorkspaceQueries,
  WorkspaceQueriesShape
>()("@recount/workspace/WorkspaceQueries") {
  static readonly layer = Layer.effect(
    WorkspaceQueries,
    Effect.gen(function* () {
      const workspaceRepo = yield* WorkspaceRepository;

      return WorkspaceQueries.of({
        findByIdForUser: Effect.fn("WorkspaceQueries.findByIdForUser")(
          function* (params) {
            return yield* workspaceRepo.findByIdForUser(params);
          }
        ),
      });
    })
  );
}
