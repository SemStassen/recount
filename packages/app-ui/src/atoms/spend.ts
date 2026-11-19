import { Spend } from "@recount/domain/spend";
import { ProjectId } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option, Schema } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "./billing.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const SpendAllocation = Schema.Struct({
  spend: Spend,
  shares: Schema.Array(
    Schema.Struct({ projectId: ProjectId, amount: Schema.BigDecimal })
  ),
});

const listSpendsQuery = workspaceQuery("v1/spend/list", {
  schema: Schema.Array(SpendAllocation),
  reactivityKeys: workspaceReactivityKeys("spends", "timeEntries"),
});

export const listViewableSpendsQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      const billing = yield* get.result(getViewableBillingQuery(workspaceId));

      if (Option.isNone(billing)) {
        return Option.none();
      }

      const spends = yield* get.result(listSpendsQuery(workspaceId));

      return Option.some(spends);
    })
  )
);
