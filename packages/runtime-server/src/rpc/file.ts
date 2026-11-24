import { FileRpcs } from "@recount/protocol/rpc/file";
import { Effect } from "effect";

import { FileOperations } from "#capabilities/file";
import { withWorkspaceExecution } from "#execution";

export const fileRpcHandlersLayer = FileRpcs.toLayer({
  "file/CreateFile": Effect.fn("Rpc.File.create")(function* (command) {
    const fileOperations = yield* FileOperations;

    return yield* fileOperations.create(command);
  }, withWorkspaceExecution),
});
