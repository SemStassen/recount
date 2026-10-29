import { Workspace } from "@recount/domain/workspace";
import { HttpUrlString } from "@recount/kernel";
import { Schema, Struct } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspacesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import { workspaceMutation } from "./workspace-rpc.ts";

const WorkspaceView = Schema.Struct({
  ...Struct.omit(Workspace.fields, ["logoFileId"]),
  logoUrl: Schema.NullOr(HttpUrlString),
});

export type WorkspaceView = typeof WorkspaceView.Type;

export const listWorkspacesQuery = rpcQuery("v1/workspace/list", {
  schema: Schema.Array(WorkspaceView),
  reactivityKeys: workspacesReactivityKeys(),
})();

export const createWorkspaceMutation = rpcMutation(
  AppRpcClient.mutation("v1/workspace/create"),
  {
    schema: WorkspaceView,
    reactivityKeys: workspacesReactivityKeys(),
  }
);

export const updateWorkspaceMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace/update"),
  {
    schema: WorkspaceView,
    reactivityKeys: workspacesReactivityKeys,
  }
);
