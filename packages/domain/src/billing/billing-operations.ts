import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ClientLookupRepository } from "#client";
import type { ClientNotFoundError } from "#client";
import { ProjectLookupRepository } from "#project";
import type { ProjectNotFoundError } from "#project";

import { BillingSettingsRepository } from "./billing-settings-repository.ts";
import { BillingSettings } from "./billing-settings.ts";
import type {
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "./commands.ts";
import { HourlyRateRepository } from "./hourly-rate-repository.ts";
import { HourlyRate, HourlyRateTarget } from "./hourly-rate.ts";

interface BillingOperationsShape {
  readonly setHourlyRate: (
    command: SetHourlyRateCommand
  ) => Effect.Effect<
    HourlyRate | null,
    ProjectNotFoundError | ClientNotFoundError
  >;
  readonly updateSettings: (
    command: UpdateBillingSettingsCommand
  ) => Effect.Effect<BillingSettings>;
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

      const transaction = yield* Transaction;

      return BillingOperations.of({
        setHourlyRate: Effect.fn("BillingOperations.setHourlyRate")(function* ({
          input: { target, amount },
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
        }, transaction.run),
        updateSettings: Effect.fn("BillingOperations.updateSettings")(
          function* ({ input: { patch } }) {
            // A Workspace that never changed its Billing Settings has no stored row yet.
            const storedSettings = yield* billingSettingsRepository.find;

            const billingSettings = Option.getOrElse(storedSettings, () =>
              BillingSettings.make({})
            );

            return yield* billingSettingsRepository.upsert(
              BillingSettings.make({ ...billingSettings, ...patch })
            );
          },
          transaction.run
        ),
      });
    })
  );
}
