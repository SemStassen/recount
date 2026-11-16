import type { CurrencyCode } from "@recount/domain/billing";
import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listSpendsQuery } from "#atoms/budget.ts";
import type { SpendView } from "#atoms/budget.ts";

export interface ViewableSpends {
  readonly currency: CurrencyCode;
  readonly spends: ReadonlyArray<SpendView>;
}

/** None when the Workspace Member may not see rates and amounts. */
export const getViewableSpendsQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      const billing = yield* get.result(getViewableBillingQuery(workspaceId));

      if (Option.isNone(billing)) {
        return Option.none<ViewableSpends>();
      }

      const spends = yield* get.result(listSpendsQuery(workspaceId));

      return Option.some<ViewableSpends>({
        currency: billing.value.settings.currency,
        spends,
      });
    })
  )
);
