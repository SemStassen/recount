import { FileRpcs } from "@recount/protocol/rpc/file";

import { actionRpcHandler } from "./action-rpc-handler.ts";

export const fileRpcHandlersLayer = FileRpcs.toLayer({
  "file/CreateFile": actionRpcHandler,
});
