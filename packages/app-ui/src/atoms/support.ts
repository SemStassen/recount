import { noReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation } from "./rpc.ts";

export const sendSupportMessageMutation = workspaceMutation(
  "support/send-message",
  { reactivityKeys: noReactivityKeys }
);
