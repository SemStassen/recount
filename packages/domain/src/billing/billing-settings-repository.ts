import { Context } from "effect";
import type { Effect } from "effect";

import type { BillingSettings } from "./billing-settings.ts";

interface BillingSettingsRepositoryShape {
  readonly get: Effect.Effect<BillingSettings>;
  readonly update: (
    billingSettings: BillingSettings
  ) => Effect.Effect<BillingSettings>;
}

/** Every Workspace has Billing Settings from its creation. */
export class BillingSettingsRepository extends Context.Service<
  BillingSettingsRepository,
  BillingSettingsRepositoryShape
>()("@recount/domain/billing/BillingSettingsRepository") {}
