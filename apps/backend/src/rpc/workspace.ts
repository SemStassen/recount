import { generateUUID, WorkspaceId } from "@recount/kernel";
import { WorkspaceRpcs } from "@recount/protocol/rpc/v1";
import {
  BadRequestError,
  InternalServerError,
  WorkspaceNotFoundError,
} from "@recount/protocol/rpc/v1/errors";
import { WorkspaceOperations } from "@recount/runtime-server";
import { CreateWorkspaceCommand } from "@recount/workspace";
import { Effect, Schema } from "effect";

export const WorkspacesRpcHandlersLayer = WorkspaceRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* WorkspaceOperations;

    return {
      "v1/workspace/get-by-id": Effect.fn("Rpc.Workspace.getById")(
        (payload) => operations.getWorkspaceById(payload),
        Effect.catchTags({
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
          "workspace/WorkspaceNotFoundError": () =>
            Effect.fail(new WorkspaceNotFoundError()),
        })
      ),
      "v1/workspace/list": Effect.fn("Rpc.Workspace.list")(
        () => operations.listWorkspaces(),
        Effect.catchTags({
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
        })
      ),
      "v1/workspace/create": Effect.fn("Rpc.Workspace.create")(
        (payload) =>
          Effect.gen(function* () {
            const command = yield* Schema.decodeUnknownEffect(
              CreateWorkspaceCommand
            )({
              id: WorkspaceId.make(generateUUID()),
              ...payload,
            }).pipe(Effect.mapError(() => new BadRequestError()));

            return yield* operations.createWorkspace(command);
          }),
        Effect.catchTags({
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
        })
      ),
    };
  })
);
