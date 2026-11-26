import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ClientLookupRepository } from "#client/operations";
import { ProjectLookupRepository } from "#project/operations";

import { BillingSettingsRepository } from "./billing-settings-repository.ts";
import { BillingSettings } from "./billing-settings.ts";
import { HourlyRateRepository } from "./hourly-rate-repository.ts";
import { HourlyRate, HourlyRateTarget } from "./hourly-rate.ts";
import {
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "./sync-commands.ts";

interface BillingOperationsShape {
  readonly setHourlyRate: CommandOperation<
    typeof SetHourlyRateCommand,
    HourlyRate | null
  >;
  readonly updateSettings: CommandOperation<
    typeof UpdateBillingSettingsCommand,
    BillingSettings
  >;
}

export class BillingOperations extends Context.Service<
  BillingOperations,
  BillingOperationsShape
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
        setHourlyRate: makeCommandOperation(
          SetHourlyRateCommand,
          workspaceActor,
          Effect.fn("BillingOperations.setHourlyRate")(function* ({
            target,
            amount,
          }) {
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
        updateSettings: makeCommandOperation(
          UpdateBillingSettingsCommand,
          workspaceActor,
          Effect.fn("BillingOperations.updateSettings")(function* ({ patch }) {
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

export const billingSyncCommandHandlers = (
  billingOperations: BillingOperations["Service"]
) => ({
  "billing/SetHourlyRate": billingOperations.setHourlyRate,
  "billing/UpdateBillingSettings": billingOperations.updateSettings,
});
