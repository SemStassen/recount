import { FileRpcs } from "@recount/protocol/rpc/v1";
import {
  CreateFileCommand,
  FileOperations,
} from "@recount/runtime-server/file";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const fileRpcHandlersLayer = FileRpcs.toLayer({
  "v1/file/create": Effect.fn("Rpc.File.create")(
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
