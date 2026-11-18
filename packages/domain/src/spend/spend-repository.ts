import type { SpendId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { SpendNotFoundError } from "./spend-errors.ts";
import type { Spend } from "./spend.ts";

interface SpendRepositoryShape {
  readonly getById: (id: SpendId) => Effect.Effect<Spend, SpendNotFoundError>;
  readonly insert: (spend: Spend) => Effect.Effect<Spend>;
  readonly update: (spend: Spend) => Effect.Effect<Spend>;
  readonly delete: (spend: Spend) => Effect.Effect<void>;
}

export class SpendRepository extends Context.Service<
  SpendRepository,
  SpendRepositoryShape
>()("@recount/domain/spend/SpendRepository") {}
