import type { CurrencyCode } from "@recount/domain/billing";
import { hasPermission } from "@recount/kernel";
import type { ProjectId, WorkspaceId } from "@recount/kernel";
import { BigDecimal, Duration, Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { getBillingQuery } from "#atoms/billing.ts";
import { listProjectBurnsQuery } from "#atoms/budget.ts";
import type { ProjectBurnView } from "#atoms/budget.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";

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
        const { role } = yield* get.result(
          getSelfWorkspaceMemberQuery(workspaceId)
        );

        if (!hasPermission(role, "viewRates")) {
          return Option.none<ProjectBurns>();
        }

        const billing = yield* get.result(getBillingQuery(workspaceId));
        const burns = yield* get.result(listProjectBurnsQuery(workspaceId));

        const burnByProject = new Map(
          burns.map((burn) => [burn.projectId, burn])
        );

        return Option.some<ProjectBurns>({
          currency: billing.settings.currency,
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
