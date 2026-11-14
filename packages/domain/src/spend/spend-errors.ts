import { SpendId } from "@recount/kernel";
import { Schema } from "effect";

export class SpendNotFoundError extends Schema.TaggedError<SpendNotFoundError>()(
  "spend/SpendNotFoundError",
  { spendId: SpendId }
) {}
