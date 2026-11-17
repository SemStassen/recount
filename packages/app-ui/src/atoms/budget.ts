import { ProjectBurn } from "@recount/domain/budget";
import type { ProjectId, WorkspaceId } from "@recount/kernel";
import { BigDecimal, Duration, Effect, Option, Schema } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "./billing.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

export const listProjectBurnsQuery = workspaceQuery(
  "v1/budget/list-project-burns",
  {
    schema: Schema.Array(ProjectBurn),
    reactivityKeys: workspaceReactivityKeys("billing", "timeEntries"),
  }
);

interface ProjectBurns {
  readonly forProject: (projectId: ProjectId) => ProjectBurn;
}

export const getViewableProjectBurnsQuery = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make(
      Effect.fnUntraced(function* (get) {
        const billing = yield* get.result(getViewableBillingQuery(workspaceId));

        if (Option.isNone(billing)) {
          return Option.none<ProjectBurns>();
        }

        const projectBurns = yield* get.result(
          listProjectBurnsQuery(workspaceId)
        );

        const projectBurnByProject = new Map(
          projectBurns.map((projectBurn) => [
            projectBurn.projectId,
            projectBurn,
          ])
        );

        return Option.some<ProjectBurns>({
          // The server lists only Projects with time or a Project Budget.
          forProject: (projectId) =>
            projectBurnByProject.get(projectId) ?? {
              projectId,
              budget: null,
              trackedDuration: Duration.zero,
              unpricedDuration: Duration.zero,
              spent: BigDecimal.fromBigInt(0n),
            },
        });
      })
    )
);
