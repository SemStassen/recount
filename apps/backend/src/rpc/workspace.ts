import { WorkspaceRpcs } from "@recount/protocol/rpc/v1";
import {
  BadRequestError,
  InternalServerError,
  WorkspaceNotFoundError,
} from "@recount/protocol/rpc/v1/errors";
import { WorkspaceOperations } from "@recount/runtime-server";
import { Effect } from "effect";

export const WorkspacesRpcHandlersLayer = WorkspaceRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* WorkspaceOperations;

    return {
      "v1/workspace/get-by-id": Effect.fn("Rpc.Workspace.getById")(
        (payload) =>
          operations
            .getWorkspaceById(payload)
            .pipe(
              Effect.flatMap((workspace) =>
                workspace === null
                  ? Effect.fail(new WorkspaceNotFoundError())
                  : Effect.succeed(workspace)
              )
            ),
        Effect.catchTags({
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
        })
      ),
      "v1/workspace/list": Effect.fn("Rpc.Workspace.list")(
        () => operations.listWorkspaces(),
        Effect.catchTags({
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
        })
      ),
      "v1/workspace/create": Effect.fn("Rpc.Workspace.create")(
        (payload) => operations.createWorkspace(payload),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
        })
      ),
    };
  })
);
