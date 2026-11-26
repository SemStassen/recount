import { makeWorkspaceSyncOperation, WorkspaceActor } from "@recount/kernel";
import type { WorkspaceSyncOperations } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ClientLookupRepository } from "#client/operations";
import { ProjectLookupRepository } from "#project/operations";

import { BillingSettingsRepository } from "./billing-settings-repository.ts";
import { BillingSettings } from "./billing-settings.ts";
import { HourlyRateRepository } from "./hourly-rate-repository.ts";
import { HourlyRate, HourlyRateTarget } from "./hourly-rate.ts";
import * as syncCommands from "./sync-commands.ts";

export class BillingOperations extends Context.Service<
  BillingOperations,
  WorkspaceSyncOperations<typeof syncCommands>
>()("@recount/domain/billing/BillingOperations") {
  static readonly layer = Layer.effect(
    BillingOperations,
    Effect.gen(function* () {
      const hourlyRateRepository = yield* HourlyRateRepository;
      const billingSettingsRepository = yield* BillingSettingsRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;
      const clientLookupRepository = yield* ClientLookupRepository;
      const workspaceActor = yield* WorkspaceActor;

      return BillingOperations.of({
        "billing/SetHourlyRate": makeWorkspaceSyncOperation(
          syncCommands.SetHourlyRateCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ target, amount }) {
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
          })
        ),
        "billing/UpdateBillingSettings": makeWorkspaceSyncOperation(
          syncCommands.UpdateBillingSettingsCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ patch }) {
            // A Workspace that never changed its Billing Settings has no stored row yet.
            const billingSettings = yield* billingSettingsRepository.find.pipe(
              Effect.map(Option.getOrElse(() => BillingSettings.make({})))
            );

            return yield* billingSettingsRepository.upsert(
              BillingSettings.make({ ...billingSettings, ...patch })
            );
          })
        ),
      });
    })
  );
}
