import type { CurrencyCode } from "@recount/domain/billing";
import { hasPermission } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { getBillingQuery } from "#atoms/billing.ts";
import { listSpendsQuery } from "#atoms/budget.ts";
import type { SpendView } from "#atoms/budget.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";

export interface ViewableSpends {
  readonly currency: CurrencyCode;
  readonly spends: ReadonlyArray<SpendView>;
}

/** None when the Workspace Member may not see rates and amounts. */
export const getViewableSpendsQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      const { role } = yield* get.result(
        getSelfWorkspaceMemberQuery(workspaceId)
      );

      if (!hasPermission(role, "viewRates")) {
        return Option.none<ViewableSpends>();
      }

      const billing = yield* get.result(getBillingQuery(workspaceId));
      const spends = yield* get.result(listSpendsQuery(workspaceId));

      return Option.some<ViewableSpends>({
        currency: billing.settings.currency,
        spends,
      });
    })
  )
);
