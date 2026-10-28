import { UploadRpcs } from "@recount/protocol/rpc/v1";
import {
  CreateUploadCommand,
  UploadOperations,
} from "@recount/runtime-server/upload";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const uploadRpcHandlersLayer = UploadRpcs.toLayer({
  "v1/upload/create": withWorkspaceExecution(
    Effect.fn("Rpc.Upload.create")(function* (payload) {
      const uploadOperations = yield* UploadOperations;

      return yield* uploadOperations.create(CreateUploadCommand.make(payload));
    })
  ),
});
