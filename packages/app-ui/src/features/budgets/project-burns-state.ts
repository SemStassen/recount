import type { CurrencyCode } from "@recount/domain/billing";
import type { ProjectId, WorkspaceId } from "@recount/kernel";
import { BigDecimal, Duration, Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listProjectBurnsQuery } from "#atoms/budget.ts";
import type { ProjectBurnView } from "#atoms/budget.ts";

export interface ProjectBurns {
  readonly currency: CurrencyCode;
  readonly forProject: (projectId: ProjectId) => ProjectBurnView;
}

const zero = BigDecimal.fromBigInt(0n);

/** None when the Workspace Member may not see rates and amounts. */
export const getViewableProjectBurnsQuery = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make(
      Effect.fnUntraced(function* (get) {
        const billing = yield* get.result(getViewableBillingQuery(workspaceId));

        if (Option.isNone(billing)) {
          return Option.none<ProjectBurns>();
        }

        const burns = yield* get.result(listProjectBurnsQuery(workspaceId));

        const burnByProject = new Map(
          burns.map((burn) => [burn.projectId, burn])
        );

        return Option.some<ProjectBurns>({
          currency: billing.value.settings.currency,
          // The server lists only Projects with time, Spend or a Project Budget.
          forProject: (projectId) =>
            burnByProject.get(projectId) ?? {
              projectId,
              budget: null,
              timeAmount: zero,
              unpricedDuration: Duration.zero,
              spend: zero,
              estimatedSpend: zero,
              spent: zero,
              isOverspent: false,
            },
        });
      })
    )
);
