import type { WorkspaceId } from "@recount/kernel";
import { workspaceHeaders } from "@recount/protocol/workspace";
import { Effect } from "effect";

import type {
  AtomRpcPayload,
  WorkspaceAtomRpcTag,
} from "#runtime/atom-rpc-client.ts";
import { CurrentWorkspace } from "#runtime/current-workspace.ts";

import { makeRpcQuery, sendRpcMutation } from "./rpc.ts";

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

export const workspaceQuery = <Tag extends WorkspaceAtomRpcTag>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) => {
  const query = makeRpcQuery(tag);

  return (workspaceId: WorkspaceId, payload: AtomRpcPayload<Tag>) =>
    query(payload, {
      headers: workspaceHeaders(workspaceId),
      reactivityKeys: reactivityKeys(workspaceId),
    });
};

export const workspaceMutation = <Tag extends WorkspaceAtomRpcTag>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) =>
  Effect.fn(tag)(function* (payload: AtomRpcPayload<Tag>) {
    const currentWorkspace = yield* CurrentWorkspace;

    return yield* sendRpcMutation(tag, payload, {
      reactivityKeys: reactivityKeys(currentWorkspace.id),
      headers: workspaceHeaders(currentWorkspace.id),
    });
  });
