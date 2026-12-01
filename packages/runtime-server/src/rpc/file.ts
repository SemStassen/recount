import { FileRpcs } from "@recount/protocol/rpc/file";

import { workspaceServerOnlyCommandRpcHandler } from "./workspace-server-only-command-rpc-handler.ts";

export const fileRpcHandlersLayer = FileRpcs.toLayer({
  "file/CreateFile": workspaceServerOnlyCommandRpcHandler,
});
