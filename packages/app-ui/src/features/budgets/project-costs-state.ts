import { hasPermission } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { getBillingQuery, listProjectTimeQuery } from "#atoms/billing.ts";
import { listSpendsQuery } from "#atoms/spends.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";

import { makeProjectCosts } from "./project-costs.ts";
import type { ProjectCosts } from "./project-costs.ts";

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

        const projectTime = yield* get.result(
          listProjectTimeQuery(workspaceId)
        );

        const spends = yield* get.result(listSpendsQuery(workspaceId));

        return Option.some(makeProjectCosts({ billing, projectTime, spends }));
      })
    )
);
