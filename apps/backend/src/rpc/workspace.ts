import { UserActor } from "@recount/kernel";
import {
  UpdateWorkspaceCommand,
  Workspace,
  WorkspaceOperations,
  WorkspacePatch,
} from "@recount/modules/workspace";
import { WorkspaceRpcs } from "@recount/protocol/rpc/v1";
import {
  WorkspaceNotFoundError,
  WorkspaceSlugReservedError,
} from "@recount/protocol/rpc/v1/errors";
import {
  CreateWorkspaceCommand,
  WorkspaceCreationOperations,
  WorkspaceQueries,
} from "@recount/runtime-server/modules/workspace";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withUserExecution } from "./with-user-execution.ts";
import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const WorkspacesRpcHandlersLayer = WorkspaceRpcs.toLayer({
  "v1/workspace/create": withUserExecution(
    Effect.fn("Rpc.Workspace.create")(
      (payload) =>
        Effect.gen(function* () {
          const workspaceCreationOperations =
            yield* WorkspaceCreationOperations;

          const command = yield* CreateWorkspaceCommand.makeEffect(payload);

          return yield* workspaceCreationOperations.create(
            Workspace.make(command)
          );
        }),
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "workspace/WorkspaceSlugReservedError": () =>
          Effect.fail(new WorkspaceSlugReservedError()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/workspace/update": withWorkspaceExecution(
    Effect.fn("Rpc.Workspace.update")(
      function* (payload) {
        const workspaceOperations = yield* WorkspaceOperations;

        const command = yield* UpdateWorkspaceCommand.makeEffect({
          patch: yield* Schema.decodeEffect(WorkspacePatch)(payload),
        });

        return yield* workspaceOperations.update(command.patch);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
        "workspace/WorkspaceNotFoundError": () =>
          Effect.fail(new WorkspaceNotFoundError()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/workspace/list": withUserExecution(
    Effect.fn("Rpc.Workspace.list")(
      () =>
        Effect.gen(function* () {
          const user = yield* UserActor;
          const workspaceQueries = yield* WorkspaceQueries;

          return yield* workspaceQueries.listForUser(user.userId);
        }),
      Effect.catchTags({
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
});
