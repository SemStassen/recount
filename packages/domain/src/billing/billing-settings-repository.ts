import type { WorkspaceWriteOrder } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { BillingSettings } from "./billing-settings.ts";

interface BillingSettingsRepositoryShape {
  readonly find: Effect.Effect<
    Option.Option<BillingSettings>,
    never,
    WorkspaceWriteOrder
  >;
  readonly upsert: (
    billingSettings: BillingSettings
  ) => Effect.Effect<BillingSettings, never, WorkspaceWriteOrder>;
}

export class BillingSettingsRepository extends Context.Service<
  BillingSettingsRepository,
  BillingSettingsRepositoryShape
>()("@recount/domain/billing/BillingSettingsRepository") {}
