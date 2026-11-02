import { billingSettingsTable, Database } from "@recount/db";
import { BillingSettings } from "@recount/domain/billing";
import { WorkspaceId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface BillingSettingsCreationRepositoryShape {
  readonly insert: (params: {
    workspaceId: WorkspaceId;
    billingSettings: BillingSettings;
  }) => Effect.Effect<BillingSettings>;
}

export class BillingSettingsCreationRepository extends Context.Service<
  BillingSettingsCreationRepository,
  BillingSettingsCreationRepositoryShape
>()("@recount/runtime-server/billing/BillingSettingsCreationRepository") {
  static readonly layer = Layer.effect(
    BillingSettingsCreationRepository,
    Effect.gen(function* () {
      const database = yield* Database;

      const insertBillingSettings = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          billingSettings: BillingSettings,
        }),
        Result: BillingSettings,
        execute: ({ workspaceId, billingSettings }) =>
          database.drizzle
            .insert(billingSettingsTable)
            .values({ ...billingSettings, workspaceId })
            .returning({ currency: billingSettingsTable.currency })
            .execute(),
      });

      return BillingSettingsCreationRepository.of({
        insert: Effect.fn("BillingSettingsCreationRepository.insert")(
          function* (params) {
            return yield* insertBillingSettings(params).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
