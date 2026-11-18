import { Database, hourlyRatesTable } from "@recount/db";
import { makeHourlyRateSeed } from "@recount/domain/seed/hourly-rate";
import type { HourlyRateSeedInput } from "@recount/domain/seed/hourly-rate";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { HourlyRateRow } from "#capabilities/billing/adapters";

/** Store an Hourly Rate in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeHourlyRateSeed`. */
export const seedHourlyRate = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & HourlyRateSeedInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const hourlyRate = makeHourlyRateSeed(input);

  const row = yield* Schema.encodeEffect(HourlyRateRow)(hourlyRate);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(hourlyRatesTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return hourlyRate;
});
