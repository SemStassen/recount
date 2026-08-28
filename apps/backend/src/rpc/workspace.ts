import { WorkspaceRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { WorkspaceOperations } from "@recount/runtime-server";
import { CreateWorkspaceCommand } from "@recount/workspace";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

export const WorkspacesRpcHandlersLayer = WorkspaceRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* WorkspaceOperations;

    return {
      "v1/workspace/get-by-id": Effect.fn("Rpc.Workspace.getById")(
        (payload) => operations.getWorkspaceById(payload),
        Effect.catchTags({
          "workspace/WorkspaceNotFoundError": () =>
            Effect.fail(new WorkspaceNotFoundError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      ),
      "v1/workspace/list": Effect.fn("Rpc.Workspace.list")(
        () => operations.listWorkspaces(),
        Effect.catchTags({
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      ),
      "v1/workspace/create": Effect.fn("Rpc.Workspace.create")(
        (payload) =>
          Effect.gen(function* () {
            const command = yield* CreateWorkspaceCommand.makeEffect(payload);

            return yield* operations.createWorkspace(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "db/DatabaseError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      ),
    };
  })
);
