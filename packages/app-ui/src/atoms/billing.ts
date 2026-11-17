import { BillingSettings, HourlyRate } from "@recount/domain/billing";
import { hasPermission } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option, Schema } from "effect";
import { Atom } from "effect/reactivity";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { getSelfWorkspaceMemberQuery } from "./workspace-members.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const BillingView = Schema.Struct({
  settings: BillingSettings,
  hourlyRates: Schema.Array(HourlyRate),
});

export type BillingView = typeof BillingView.Type;

export const getBillingQuery = workspaceQuery("v1/billing/get", {
  schema: BillingView,
  reactivityKeys: workspaceReactivityKeys("billing"),
});

export const getViewableBillingQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      const { role } = yield* get.result(
        getSelfWorkspaceMemberQuery(workspaceId)
      );

      if (!hasPermission(role, "viewRates")) {
        return Option.none<BillingView>();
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
          return Option.none<BillingView>();
        }

        const billing = yield* get.result(getBillingQuery(workspaceId));

        return Option.some(billing);
      })
    )
);
