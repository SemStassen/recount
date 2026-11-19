import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "./billing.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const listSpendsQuery = workspaceQuery("v1/spend/list", {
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
