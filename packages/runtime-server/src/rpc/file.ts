import { FileRpcs } from "@recount/protocol/rpc/file";

import { workspaceAction } from "./workspace-action.ts";

export const fileRpcHandlersLayer = FileRpcs.toLayer({
  "file/CreateFile": workspaceAction,
});
