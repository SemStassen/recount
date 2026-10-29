import { Transaction, WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ProjectLookupRepository } from "#project";
import type { ProjectNotFoundError } from "#project";
import { WorkspaceMemberLookupRepository } from "#workspace-member";
import type { WorkspaceMemberNotFoundError } from "#workspace-member";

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
    ProjectNotFoundError | WorkspaceMemberNotFoundError
  >;
  readonly updateSettings: (
    command: UpdateBillingSettingsCommand
  ) => Effect.Effect<BillingSettings>;
}

export class BillingOperations extends Context.Service<
  BillingOperations,
  BillingOperationsShape
>()("@recount/billing/BillingOperations") {
  static readonly layer = Layer.effect(
    BillingOperations,
    Effect.gen(function* () {
      const hourlyRateRepository = yield* HourlyRateRepository;
      const billingSettingsRepository = yield* BillingSettingsRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const transaction = yield* Transaction;
      const workspaceActor = yield* WorkspaceActor;

      const ensureTargetExists = (target: HourlyRateTarget) =>
        HourlyRateTarget.match(target, {
          Workspace: () => Effect.void,
          WorkspaceMember: ({ workspaceMemberId }) =>
            Effect.asVoid(
              workspaceMemberLookupRepository.getById({
                workspaceId: workspaceActor.workspaceId,
                workspaceMemberId,
              })
            ),
          Project: ({ projectId }) =>
            Effect.asVoid(projectLookupRepository.getById(projectId)),
        });

      return BillingOperations.of({
        setHourlyRate: Effect.fn("BillingOperations.setHourlyRate")(function* ({
          input: { target, amount },
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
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
            })
          );
        }),
        updateSettings: Effect.fn("BillingOperations.updateSettings")(
          function* ({ input: { patch } }) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const billingSettings = yield* billingSettingsRepository.get;

                return yield* billingSettingsRepository.update(
                  BillingSettings.make({ ...billingSettings, ...patch })
                );
              })
            );
          }
        ),
      });
    })
  );
}
