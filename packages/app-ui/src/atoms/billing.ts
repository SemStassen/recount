import { hasPermission } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import type { RpcSuccess } from "./rpc.ts";
import { getSelfWorkspaceMemberQuery } from "./workspace-member.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

export type BillingView = RpcSuccess<"v1/billing/get">;

export const getBillingQuery = workspaceQuery("v1/billing/get", {
  reactivityKeys: workspaceReactivityKeys("billing"),
});

export const getViewableBillingQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      const { role } = yield* get.result(
        getSelfWorkspaceMemberQuery(workspaceId)
      );

      if (!hasPermission(role, "viewRates")) {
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

        if (!hasPermission(role, "manageBilling")) {
          return Option.none();
        }

        const billing = yield* get.result(getBillingQuery(workspaceId));

        return Option.some(billing);
      })
    )
);
