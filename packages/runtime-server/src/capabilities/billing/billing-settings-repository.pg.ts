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

    const findBillingSettings = SqlSchema.findOneOption({
      Request: Schema.Void,
      Result: BillingSettings,
      execute: () =>
        database.drizzle
          .select()
          .from(billingSettingsTable)
          .where(
            eq(billingSettingsTable.workspaceId, workspaceActor.workspaceId)
          )
          .limit(1)
          .for("no key update")
          .execute(),
    });

    const upsertBillingSettings = SqlSchema.findOne({
      Request: BillingSettings,
      Result: BillingSettings,
      execute: (billingSettings) =>
        database.drizzle
          .insert(billingSettingsTable)
          .values({
            ...billingSettings,
            workspaceId: workspaceActor.workspaceId,
          })
          .onConflictDoUpdate({
            target: billingSettingsTable.workspaceId,
            set: billingSettings,
          })
          .returning()
          .execute(),
    });

    return BillingSettingsRepository.of({
      find: findBillingSettings().pipe(
        Effect.orDie,
        Effect.withSpan("BillingSettingsRepository.find")
      ),
      upsert: Effect.fn("BillingSettingsRepository.upsert")(
        function* (billingSettings) {
          return yield* upsertBillingSettings(billingSettings).pipe(
            Effect.orDie
          );
        }
      ),
    });
  })
);
