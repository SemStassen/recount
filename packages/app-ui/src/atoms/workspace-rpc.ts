import type { WorkspaceId } from "@recount/kernel";
import { workspaceHeaders } from "@recount/protocol/workspace";
import { Atom } from "effect/reactivity";

import type { AtomRpcPayload, AtomRpcTag } from "#runtime/atom-rpc-client.ts";

import { rpcMutation, rpcQuery } from "./rpc.ts";

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

export const workspaceQuery = <Tag extends AtomRpcTag>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) => {
  const query = rpcQuery(tag);

  return (workspaceId: WorkspaceId, payload: AtomRpcPayload<Tag>) =>
    query(payload, {
      headers: workspaceHeaders(workspaceId),
      reactivityKeys: reactivityKeys(workspaceId),
    });
};

export const workspaceMutation = <Tag extends AtomRpcTag>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) =>
  Atom.family((workspaceId: WorkspaceId) =>
    rpcMutation(tag, {
      reactivityKeys: reactivityKeys(workspaceId),
      headers: workspaceHeaders(workspaceId),
    })
  );
