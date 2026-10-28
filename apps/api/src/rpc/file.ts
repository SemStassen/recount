import { FileRpcs } from "@recount/protocol/rpc/v1";
import {
  CreateFileCommand,
  FileOperations,
} from "@recount/runtime-server/file";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const fileRpcHandlersLayer = FileRpcs.toLayer({
  "v1/file/create": withWorkspaceExecution(
    Effect.fn("Rpc.File.create")(function* (payload) {
      const fileOperations = yield* FileOperations;

      return yield* fileOperations.create(CreateFileCommand.make(payload));
    })
  ),
});
