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

      const ensureTargetExists = (target: HourlyRateTarget) =>
        HourlyRateTarget.match(target, {
          Workspace: () => Effect.void,
          Client: ({ clientId }) =>
            Effect.asVoid(clientLookupRepository.getById(clientId)),
          Project: ({ projectId }) =>
            Effect.asVoid(projectLookupRepository.getById(projectId)),
        });

      return BillingOperations.of({
        setHourlyRate: Effect.fn("BillingOperations.setHourlyRate")(function* ({
          input: { target, amount },
        }) {
          yield* ensureTargetExists(target);

          const existing = yield* hourlyRateRepository.findByTarget(target);

          if (amount === null) {
            if (Option.isSome(existing)) {
              yield* hourlyRateRepository.delete(existing.value);
            }

            return null;
          }

          const hourlyRate = HourlyRate.make({ target, amount });

          return Option.isSome(existing)
            ? yield* hourlyRateRepository.update(hourlyRate)
            : yield* hourlyRateRepository.insert(hourlyRate);
        }, transaction.run),
        updateSettings: Effect.fn("BillingOperations.updateSettings")(
          function* ({ input: { patch } }) {
            const billingSettings = yield* billingSettingsRepository.get;

            return yield* billingSettingsRepository.update(
              BillingSettings.make({ ...billingSettings, ...patch })
            );
          },
          transaction.run
        ),
      });
    })
  );
}
