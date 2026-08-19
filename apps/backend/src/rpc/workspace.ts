import { WorkspaceRpcs } from "@recount/protocol/rpc/v1";
import {
  BadRequestError,
  InternalServerError,
} from "@recount/protocol/rpc/v1/errors";
import { WorkspaceOperations } from "@recount/runtime-server";
import { Effect } from "effect";

export const WorkspacesRpcHandlersLayer = WorkspaceRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* WorkspaceOperations;

    return {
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
