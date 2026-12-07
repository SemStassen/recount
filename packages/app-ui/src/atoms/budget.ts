import type { WorkspaceId } from "@recount/kernel";
import { Array, Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "./billing.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./rpc.ts";

const getBudgetQuery = workspaceQuery("budget/get", {
  reactivityKeys: workspaceReactivityKeys(
    "billing",
    "projects",
    "spends",
    "timeEntries"
  ),
});

export const getViewableBudgetsQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      const billing = yield* get.result(getViewableBillingQuery(workspaceId));

      if (Option.isNone(billing)) {
        return Option.none();
      }

      const { projectBurns, retainerPeriods } = yield* get.result(
        getBudgetQuery(workspaceId)
      );

      return Option.some({
        projectBurns: new Map(
          projectBurns.map((projectBurn) => [
            projectBurn.projectId,
            projectBurn,
          ])
        ),
        retainerPeriods: Array.groupBy(
          retainerPeriods,
          ({ projectId }) => projectId
        ),
      });
    })
  )
);
