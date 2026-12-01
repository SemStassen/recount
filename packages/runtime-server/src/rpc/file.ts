import { FileRpcs } from "@recount/protocol/rpc/file";

import { workspaceActionRpcHandler } from "./workspace-action-rpc-handler.ts";

export const fileRpcHandlersLayer = FileRpcs.toLayer({
  "file/CreateFile": workspaceActionRpcHandler,
});
