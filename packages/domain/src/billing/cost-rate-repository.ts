import { Context } from "effect";
import type { Effect } from "effect";

import type { CostRate, CostRateTarget } from "./cost-rate.ts";

interface CostRateRepositoryShape {
  readonly upsert: (costRate: CostRate) => Effect.Effect<CostRate>;
  readonly delete: (target: CostRateTarget) => Effect.Effect<void>;
}

export class CostRateRepository extends Context.Service<
  CostRateRepository,
  CostRateRepositoryShape
>()("@recount/domain/billing/CostRateRepository") {}
