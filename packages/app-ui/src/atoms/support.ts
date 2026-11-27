import { workspaceMutation } from "./workspace-rpc.ts";

export const sendSupportMessageMutation = workspaceMutation(
  "support/send-message",
  { reactivityKeys: () => [] }
);
