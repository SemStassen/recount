import { ProjectBurn } from "@recount/domain/budget";
import type { ProjectId, WorkspaceId } from "@recount/kernel";
import { Effect, Option, Schema } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "./billing.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const listProjectBurnsQuery = workspaceQuery("v1/budget/list-project-burns", {
  schema: Schema.Array(ProjectBurn),
  reactivityKeys: workspaceReactivityKeys("billing", "timeEntries"),
});

export const getViewableProjectBurnsQuery = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make(
      Effect.fnUntraced(function* (get) {
        const billing = yield* get.result(getViewableBillingQuery(workspaceId));

        if (Option.isNone(billing)) {
          return Option.none<ReadonlyMap<ProjectId, ProjectBurn>>();
        }

        const projectBurns = yield* get.result(
          listProjectBurnsQuery(workspaceId)
        );

        return Option.some<ReadonlyMap<ProjectId, ProjectBurn>>(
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
