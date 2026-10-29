import { billingSettingsTable, Database } from "@recount/db";
import { BillingSettings } from "@recount/domain/billing";
import { BillingSettingsRepository } from "@recount/domain/billing/ports";
import { WorkspaceActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const billingSettingsRepositoryPgLayer = Layer.effect(
  BillingSettingsRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getBillingSettings = SqlSchema.findOne({
      Request: Schema.Void,
      Result: BillingSettings,
      execute: () =>
        database.drizzle
          .select({ currency: billingSettingsTable.currency })
          .from(billingSettingsTable)
          .where(
            eq(billingSettingsTable.workspaceId, workspaceActor.workspaceId)
          )
          .limit(1)
          .for("no key update")
          .execute(),
    });

    const updateBillingSettings = SqlSchema.findOne({
      Request: BillingSettings,
      Result: BillingSettings,
      execute: (billingSettings) =>
        database.drizzle
          .update(billingSettingsTable)
          .set(billingSettings)
          .where(
            eq(billingSettingsTable.workspaceId, workspaceActor.workspaceId)
          )
          .returning({ currency: billingSettingsTable.currency })
          .execute(),
    });

    return BillingSettingsRepository.of({
      get: getBillingSettings().pipe(
        Effect.orDie,
        Effect.withSpan("BillingSettingsRepository.get")
      ),
      update: Effect.fn("BillingSettingsRepository.update")(
        function* (billingSettings) {
          return yield* updateBillingSettings(billingSettings).pipe(
            Effect.orDie
          );
        }
      ),
    });
  })
);
