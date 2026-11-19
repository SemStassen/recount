import { Database, hourlyRatesTable } from "@recount/db";
import { makeHourlyRateFixture } from "@recount/domain/fixtures/hourly-rate";
import type { HourlyRateFixtureInput } from "@recount/domain/fixtures/hourly-rate";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { HourlyRateRow } from "#capabilities/billing/adapters";

/** Store an Hourly Rate in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeHourlyRateFixture`. */
export const seedHourlyRate = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & HourlyRateFixtureInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const hourlyRate = makeHourlyRateFixture(input);

  const row = yield* Schema.encodeEffect(HourlyRateRow)(hourlyRate);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(hourlyRatesTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return hourlyRate;
});
