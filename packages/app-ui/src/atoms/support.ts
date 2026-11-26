import type { WorkspaceId } from "@recount/kernel";
import { Atom } from "effect/reactivity";

import { rpcMutation } from "./rpc.ts";
import { workspaceHeaders } from "./workspace-headers.ts";

export const sendSupportMessageMutation = Atom.family(
  (workspaceId: WorkspaceId) =>
    rpcMutation("support/send-message", {
      reactivityKeys: [],
      headers: workspaceHeaders(workspaceId),
    })
);
