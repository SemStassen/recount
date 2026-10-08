import { SessionActor } from "@recount/kernel";
import { Workspace } from "@recount/modules/workspace";
import { WorkspaceRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceSlugReservedError } from "@recount/protocol/rpc/v1/errors";
import {
  CreateWorkspaceCommand,
  WorkspaceQueries,
} from "@recount/runtime-server/modules/workspace";
import { WorkspaceOperations } from "@recount/runtime-server/operations";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

export const WorkspacesRpcHandlersLayer = WorkspaceRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* WorkspaceOperations;
    const queries = yield* WorkspaceQueries;

    return {
      "v1/workspace/create": Effect.fn("Rpc.Workspace.create")(
        (payload) =>
          Effect.gen(function* () {
            const command = yield* CreateWorkspaceCommand.makeEffect(payload);

            return yield* operations.createWorkspace(Workspace.make(command));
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
      ),
      "v1/workspace/list": Effect.fn("Rpc.Workspace.list")(
        () =>
          Effect.gen(function* () {
            const session = yield* SessionActor;

            return yield* queries.listForUser(session.userId);
          }),
        Effect.catchTags({
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      ),
    };
  })
);
