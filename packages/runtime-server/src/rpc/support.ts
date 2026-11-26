import { SupportRpcs } from "@recount/protocol/rpc/support";

import { workspaceAction } from "./workspace-action.ts";

export const supportRpcHandlersLayer = SupportRpcs.toLayer({
  "support/SendSupportMessage": workspaceAction,
});
