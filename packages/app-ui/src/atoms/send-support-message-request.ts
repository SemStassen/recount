import { noReactivityKeys } from "./reactivity-keys.ts";
import { workspaceRequest } from "./rpc.ts";

export const sendSupportMessageRequest = workspaceRequest(
  "support/send-message",
  { reactivityKeys: noReactivityKeys }
);
