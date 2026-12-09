import type { WorkspaceId } from "@recount/kernel";
import { Array, Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { workspacesReactivityKeys } from "./reactivity-keys.ts";
import { userRequest, userQuery } from "./rpc.ts";

export const listWorkspacesQuery = userQuery("workspace/list", {
  reactivityKeys: workspacesReactivityKeys(),
})();

export const getWorkspaceQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      const workspaces = yield* get.result(listWorkspacesQuery);

      return Array.findFirst(workspaces, ({ id }) => id === workspaceId).pipe(
        Option.getOrThrow
      );
    })
  )
);

export const createWorkspaceRequest = userRequest("workspace/create", {
  reactivityKeys: workspacesReactivityKeys(),
});

export const setLastActiveWorkspaceRequest = userRequest(
  "identity/set-last-active-workspace"
);
