import { FileRpcs } from "@recount/protocol/rpc/file";

import { serverOnlyCommandRpcHandler } from "./server-only-command-rpc-handler.ts";

export const fileRpcHandlersLayer = FileRpcs.toLayer({
  "file/CreateFile": serverOnlyCommandRpcHandler,
});
