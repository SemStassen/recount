import type { WorkspaceId } from "@recount/kernel";
import { workspaceHeaders } from "@recount/protocol/workspace";
import { Atom } from "effect/reactivity";

import { rpcMutation } from "./rpc.ts";

export const sendSupportMessageMutation = Atom.family(
  (workspaceId: WorkspaceId) =>
    rpcMutation("support/send-message", {
      reactivityKeys: [],
      headers: workspaceHeaders(workspaceId),
    })
);
