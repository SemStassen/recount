import { hasPermission } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { getSelfWorkspaceMemberQuery } from "./workspace-member.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

export const getBillingQuery = workspaceQuery("billing/get", {
  reactivityKeys: workspaceReactivityKeys("billing"),
});

export const getViewableBillingQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      const { role } = yield* get.result(
        getSelfWorkspaceMemberQuery(workspaceId)
      );

      if (!hasPermission(role, "economics:read")) {
        return Option.none();
      }

      const billing = yield* get.result(getBillingQuery(workspaceId));

      return Option.some(billing);
    })
  )
);

export const getManageableBillingQuery = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make(
      Effect.fnUntraced(function* (get) {
        const { role } = yield* get.result(
          getSelfWorkspaceMemberQuery(workspaceId)
        );

        if (!hasPermission(role, "billing:write")) {
          return Option.none();
        }

        const billing = yield* get.result(getBillingQuery(workspaceId));

        return Option.some(billing);
      })
    )
);
