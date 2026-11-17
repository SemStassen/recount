import type { ProjectId, WorkspaceId } from "@recount/kernel";
import { BigDecimal, Duration, Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listProjectBurnsQuery } from "#atoms/budget.ts";
import type { ProjectBurnView } from "#atoms/budget.ts";

export interface ProjectBurns {
  readonly forProject: (projectId: ProjectId) => ProjectBurnView;
}

const zero = BigDecimal.fromBigInt(0n);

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
              spent: zero,
              isOverspent: false,
            },
        });
      })
    )
);
