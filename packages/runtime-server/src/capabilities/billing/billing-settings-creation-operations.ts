import { BillingSettings } from "@recount/domain/billing";
import { Context, Effect, Layer } from "effect";

import { BillingSettingsCreationRepository } from "./billing-settings-creation-repository.ts";
import type { CreateBillingSettingsCommand } from "./commands.ts";

/** Workspace creation gives each new Workspace its Billing Settings. */
interface BillingSettingsCreationOperationsShape {
  readonly create: (
    command: CreateBillingSettingsCommand
  ) => Effect.Effect<BillingSettings>;
}

export class BillingSettingsCreationOperations extends Context.Service<
  BillingSettingsCreationOperations,
  BillingSettingsCreationOperationsShape
>()("@recount/runtime-server/billing/BillingSettingsCreationOperations") {
  static readonly layer = Layer.effect(
    BillingSettingsCreationOperations,
    Effect.gen(function* () {
      const billingSettingsCreationRepository =
        yield* BillingSettingsCreationRepository;

      return BillingSettingsCreationOperations.of({
        create: Effect.fn("BillingSettingsCreationOperations.create")(
          function* ({ workspaceId, currency }) {
            return yield* billingSettingsCreationRepository.insert({
              workspaceId,
              billingSettings: BillingSettings.make({ currency }),
            });
          }
        ),
      });
    })
  );
}
