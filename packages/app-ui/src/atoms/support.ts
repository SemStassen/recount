import { workspaceRequest } from "./rpc.ts";

export const sendSupportMessageRequest = workspaceRequest(
  "support/send-message"
);
