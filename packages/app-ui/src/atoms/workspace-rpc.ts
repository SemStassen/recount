import type { WorkspaceId } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Atom } from "effect/reactivity";
import type { Rpc } from "effect/rpc";

import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { AppRpc, RpcPayload } from "./rpc.ts";

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

export const workspaceHeaders = (workspaceId: WorkspaceId) => ({
  [workspaceIdHeader]: workspaceId,
});

export const workspaceMutation = <Payload, Success, Failure>(
  makeMutation: () => Parameters<
    typeof rpcMutation<Payload, Success, Failure>
  >[0],
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) =>
  Atom.family((workspaceId: WorkspaceId) =>
    rpcMutation(makeMutation(), {
      reactivityKeys: reactivityKeys(workspaceId),
      headers: workspaceHeaders(workspaceId),
    })
  );

export const workspaceQuery = <Tag extends Rpc.Tag<AppRpc>>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) => {
  const query = rpcQuery(tag);

  return (workspaceId: WorkspaceId, payload: RpcPayload<Tag>) =>
    query(payload, {
      headers: workspaceHeaders(workspaceId),
      reactivityKeys: reactivityKeys(workspaceId),
    });
};
