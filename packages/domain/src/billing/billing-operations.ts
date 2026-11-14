import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ClientLookupRepository } from "#client";
import { ProjectLookupRepository } from "#project";
import { WorkspaceMemberLookupRepository } from "#workspace-member";

import { BillingSettingsRepository } from "./billing-settings-repository.ts";
import { BillingSettings } from "./billing-settings.ts";
import {
  SetCostRateCommand,
  SetHourlyRateCommand,
  SetProjectBudgetCommand,
  UpdateBillingSettingsCommand,
} from "./commands.ts";
import { CostRateRepository } from "./cost-rate-repository.ts";
import { CostRate, CostRateTarget } from "./cost-rate.ts";
import { HourlyRateRepository } from "./hourly-rate-repository.ts";
import { HourlyRate, HourlyRateTarget } from "./hourly-rate.ts";
import { ProjectBudgetRepository } from "./project-budget-repository.ts";
import { ProjectBudget } from "./project-budget.ts";

interface BillingOperationsShape {
  readonly setHourlyRate: CommandOperation<
    typeof SetHourlyRateCommand,
    HourlyRate | null
  >;
  readonly setCostRate: CommandOperation<
    typeof SetCostRateCommand,
    CostRate | null
  >;
  readonly setProjectBudget: CommandOperation<
    typeof SetProjectBudgetCommand,
    ProjectBudget | null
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
      const costRateRepository = yield* CostRateRepository;
      const projectBudgetRepository = yield* ProjectBudgetRepository;
      const billingSettingsRepository = yield* BillingSettingsRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;
      const clientLookupRepository = yield* ClientLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const workspaceActor = yield* WorkspaceActor;

      return BillingOperations.of({
        setHourlyRate: makeCommandOperation(
          SetHourlyRateCommand,
          workspaceActor,
          Effect.fn("BillingOperations.setHourlyRate")(function* ({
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
          })
        ),
        setCostRate: makeCommandOperation(
          SetCostRateCommand,
          workspaceActor,
          Effect.fn("BillingOperations.setCostRate")(function* ({
            input: { target, amount },
          }) {
            yield* CostRateTarget.match(target, {
              Workspace: () => Effect.void,
              WorkspaceMember: ({ workspaceMemberId }) =>
                Effect.asVoid(
                  workspaceMemberLookupRepository.getById({
                    workspaceId: workspaceActor.workspaceId,
                    workspaceMemberId,
                  })
                ),
            });

            if (amount === null) {
              yield* costRateRepository.delete(target);

              return null;
            }

            return yield* costRateRepository.upsert(
              CostRate.make({ target, amount })
            );
          })
        ),
        setProjectBudget: makeCommandOperation(
          SetProjectBudgetCommand,
          workspaceActor,
          Effect.fn("BillingOperations.setProjectBudget")(function* ({
            input: { projectId, amount },
          }) {
            yield* projectLookupRepository.getById(projectId);

            if (amount === null) {
              yield* projectBudgetRepository.delete(projectId);

              return null;
            }

            return yield* projectBudgetRepository.upsert(
              ProjectBudget.make({ projectId, amount })
            );
          })
        ),
        updateSettings: makeCommandOperation(
          UpdateBillingSettingsCommand,
          workspaceActor,
          Effect.fn("BillingOperations.updateSettings")(function* ({
            input: { patch },
          }) {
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
