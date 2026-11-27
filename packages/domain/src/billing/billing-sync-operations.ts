import { makeWorkspaceSyncOperation } from "@recount/kernel";
import type { WorkspaceSyncOperationsOf } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ClientLookupRepository } from "#client/operations";
import { ProjectLookupRepository } from "#project/operations";

import { BillingSettingsRepository } from "./billing-settings-repository.ts";
import { BillingSettings } from "./billing-settings.ts";
import { HourlyRateRepository } from "./hourly-rate-repository.ts";
import { HourlyRate, HourlyRateTarget } from "./hourly-rate.ts";
import * as syncCommands from "./sync-commands.ts";

export class BillingSyncOperations extends Context.Service<
  BillingSyncOperations,
  WorkspaceSyncOperationsOf<typeof syncCommands>
>()("@recount/domain/billing/BillingSyncOperations") {
  static readonly layer = Layer.effect(
    BillingSyncOperations,
    Effect.gen(function* () {
      const hourlyRateRepository = yield* HourlyRateRepository;
      const billingSettingsRepository = yield* BillingSettingsRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;
      const clientLookupRepository = yield* ClientLookupRepository;

      return BillingSyncOperations.of({
        "billing/SetHourlyRate": yield* makeWorkspaceSyncOperation(
          syncCommands.SetHourlyRateCommand,
          function* ({ target, amount }) {
            yield* HourlyRateTarget.match(target, {
              Workspace: () => Effect.void,
              Client: ({ clientId }) =>
                Effect.asVoid(clientLookupRepository.getById(clientId)),
              Project: ({ projectId }) =>
                Effect.asVoid(projectLookupRepository.getById(projectId)),
            });

            if (amount === null) {
              yield* hourlyRateRepository.delete(target);

              return null;
            }

            return yield* hourlyRateRepository.upsert(
              HourlyRate.make({ target, amount })
            );
          }
        ),
        "billing/UpdateBillingSettings": yield* makeWorkspaceSyncOperation(
          syncCommands.UpdateBillingSettingsCommand,
          function* ({ patch }) {
            // A Workspace that never changed its Billing Settings has no stored row yet.
            const billingSettings = yield* billingSettingsRepository.find.pipe(
              Effect.map(Option.getOrElse(() => BillingSettings.make({})))
            );

            return yield* billingSettingsRepository.upsert(
              BillingSettings.make({ ...billingSettings, ...patch })
            );
          }
        ),
      });
    })
  );
}
