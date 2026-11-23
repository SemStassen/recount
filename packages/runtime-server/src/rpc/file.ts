import { FileRpcs } from "@recount/protocol/rpc";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { CreateFileCommand, FileOperations } from "#capabilities/file";

import { withWorkspaceExecution } from "../execution/request-execution.ts";

export const fileRpcHandlersLayer = FileRpcs.toLayer({
  "file/create": Effect.fn("Rpc.File.create")(
    function* (payload) {
      const fileOperations = yield* FileOperations;

      const command = yield* CreateFileCommand.makeEffect({
        input: payload,
      });

      return yield* fileOperations.create(command);
    },
    withWorkspaceExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    )
  ),
});
