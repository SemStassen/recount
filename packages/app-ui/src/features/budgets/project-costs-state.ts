import type { CurrencyCode } from "@recount/domain/billing";
import { hasPermission } from "@recount/kernel";
import type { ProjectId, WorkspaceId } from "@recount/kernel";
import { BigDecimal, Duration, Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { getBillingQuery } from "#atoms/billing.ts";
import { listProjectCostsQuery, listSpendsQuery } from "#atoms/budget.ts";
import type { ProjectCostView, SpendView } from "#atoms/budget.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";

export interface ProjectCosts {
  readonly currency: CurrencyCode;
  readonly spends: ReadonlyArray<SpendView>;
  readonly forProject: (projectId: ProjectId) => ProjectCostView;
}

const zero = BigDecimal.fromBigInt(0n);

/** None when the Workspace Member may not see rates and amounts. */
export const getViewableProjectCostsQuery = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make(
      Effect.fnUntraced(function* (get) {
        const { role } = yield* get.result(
          getSelfWorkspaceMemberQuery(workspaceId)
        );

        if (!hasPermission(role, "viewRates")) {
          return Option.none<ProjectCosts>();
        }

        const billing = yield* get.result(getBillingQuery(workspaceId));
        const costs = yield* get.result(listProjectCostsQuery(workspaceId));
        const spends = yield* get.result(listSpendsQuery(workspaceId));

        const costByProject = new Map(
          costs.map((cost) => [cost.projectId, cost])
        );

        return Option.some<ProjectCosts>({
          currency: billing.settings.currency,
          spends,
          // The server lists only Projects with time, Spend or a Project Budget.
          forProject: (projectId) =>
            costByProject.get(projectId) ?? {
              projectId,
              budget: null,
              timeCost: zero,
              uncostedDuration: Duration.zero,
              spend: zero,
              estimatedSpend: zero,
              spent: zero,
            },
        });
      })
    )
);
