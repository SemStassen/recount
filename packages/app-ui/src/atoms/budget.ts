import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "./billing.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./rpc.ts";

const listProjectBurnsQuery = workspaceQuery("budget/list-project-burns", {
  reactivityKeys: workspaceReactivityKeys(
    "billing",
    "projects",
    "spends",
    "timeEntries"
  ),
});

export const listViewableProjectBurnsQuery = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make(
      Effect.fnUntraced(function* (get) {
        const billing = yield* get.result(getViewableBillingQuery(workspaceId));

        if (Option.isNone(billing)) {
          return Option.none();
        }

        const projectBurns = yield* get.result(
          listProjectBurnsQuery(workspaceId)
        );

        return Option.some(
          new Map(
            projectBurns.map((projectBurn) => [
              projectBurn.projectId,
              projectBurn,
            ])
          )
        );
      })
    )
);
