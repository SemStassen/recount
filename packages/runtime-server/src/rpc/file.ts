import { CreateFileCommand } from "@recount/domain/file";
import { FileRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { FileOperations } from "#capabilities/file";
import { withWorkspaceExecution } from "#execution";

export const fileRpcHandlersLayer = FileRpcs.toLayer({
  "file/create": Effect.fn("Rpc.File.create")(function* (payload) {
    const fileOperations = yield* FileOperations;

    const command = CreateFileCommand.make({
      input: payload,
    });

    return yield* fileOperations.create(command);
  }, withWorkspaceExecution),
});
