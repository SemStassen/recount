import { UserActor } from "@recount/kernel";
import { WorkspaceRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceSlugTakenError } from "@recount/protocol/rpc/v1/errors";
import {
  CreateWorkspaceCommand,
  WorkspaceCreationOperations,
  WorkspaceQueries,
} from "@recount/runtime-server/workspace";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withUserExecution } from "./with-user-execution.ts";

export const workspaceRpcHandlersLayer = WorkspaceRpcs.toLayer({
  "v1/workspace/create": withUserExecution(
    Effect.fn("Rpc.Workspace.create")(
      (payload) =>
        Effect.gen(function* () {
          const workspaceCreationOperations =
            yield* WorkspaceCreationOperations;

          const command = yield* CreateWorkspaceCommand.makeEffect(payload);

          return yield* workspaceCreationOperations.create(command);
        }),
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(HttpApiError.BadRequest.make())
      ),
      Effect.catchTags({
        "workspace/WorkspaceSlugTakenError": () =>
          Effect.fail(WorkspaceSlugTakenError.make()),
      })
    )
  ),
  "v1/workspace/list": withUserExecution(
    Effect.fn("Rpc.Workspace.list")(() =>
      Effect.gen(function* () {
        const userActor = yield* UserActor;
        const workspaceQueries = yield* WorkspaceQueries;

        return yield* workspaceQueries.listForUser(userActor.userId);
      })
    )
  ),
});
