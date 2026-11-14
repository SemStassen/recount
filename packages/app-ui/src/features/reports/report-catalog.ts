import type { Activity } from "@recount/domain/activity";
import {
  amountForTime,
  effectiveCostRate,
  effectiveHourlyRate,
} from "@recount/domain/billing";
import type { CurrencyCode, HourlyRateAmount } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import type { TimeEntry } from "@recount/domain/time-entry";
import { BigDecimal, DateTime, Option } from "effect";
import type { Duration } from "effect";

import type { BillingView } from "#atoms/billing.ts";
import type { ProjectView } from "#atoms/projects.ts";

export interface Classification {
  readonly project: ProjectView | undefined;
  readonly client: Client | undefined;
  readonly activity: Activity | undefined;
  readonly isBillable: boolean;
  readonly duration: Duration.Duration;
  /** Null when the time is not billable, no rate applies, or rates are hidden. */
  readonly hourlyRate: HourlyRateAmount | null;
  /** Zero when `hourlyRate` is null. */
  readonly billableAmount: BigDecimal.BigDecimal;
  /** Null when no Cost Rate applies or rates are hidden. */
  readonly costRate: HourlyRateAmount | null;
  /** Zero when `costRate` is null. */
  readonly cost: BigDecimal.BigDecimal;
}

export interface ReportCatalog {
  /** None when the Workspace Member may not see rates and amounts. */
  readonly currency: Option.Option<CurrencyCode>;
  readonly classify: (timeEntry: TimeEntry) => Classification;
}

const noAmount = BigDecimal.fromBigInt(0n);

export function makeReportCatalog({
  billing,
  projects,
  clients,
  activities,
}: {
  readonly billing: Option.Option<BillingView>;
  readonly projects: ReadonlyArray<ProjectView>;
  readonly clients: ReadonlyArray<Client>;
  readonly activities: ReadonlyArray<Activity>;
}): ReportCatalog {
  const projectsById = new Map(
    projects.map((project) => [project.id, project])
  );

  const clientsById = new Map(clients.map((client) => [client.id, client]));

  const activitiesById = new Map(
    activities.map((activity) => [activity.id, activity])
  );

  return {
    currency: Option.map(billing, ({ settings }) => settings.currency),
    classify: ({
      workspaceMemberId,
      projectId,
      activityId,
      startedAt,
      stoppedAt,
    }) => {
      const project =
        projectId === null ? undefined : projectsById.get(projectId);

      const client =
        project?.clientId == null
          ? undefined
          : clientsById.get(project.clientId);

      const duration = DateTime.distance(startedAt, stoppedAt);

      const rate = Option.match(billing, {
        onNone: () => null,
        onSome: ({ hourlyRates, settings }) => {
          const hourlyRate =
            project?.isBillable === true
              ? effectiveHourlyRate(hourlyRates, {
                  projectId,
                  clientId: project.clientId,
                })
              : null;

          if (hourlyRate === null) {
            return null;
          }

          return {
            hourlyRate,
            amount: amountForTime(duration, hourlyRate, settings.currency),
          };
        },
      });

      const costRate = Option.match(billing, {
        onNone: () => null,
        onSome: ({ costRates }) =>
          effectiveCostRate(costRates, workspaceMemberId),
      });

      const cost = Option.match(billing, {
        onNone: () => noAmount,
        onSome: ({ settings }) =>
          costRate === null
            ? noAmount
            : amountForTime(duration, costRate, settings.currency),
      });

      return {
        project,
        client,
        activity:
          activityId === null ? undefined : activitiesById.get(activityId),
        isBillable: project?.isBillable ?? false,
        duration,
        hourlyRate: rate === null ? null : rate.hourlyRate,
        billableAmount: rate === null ? noAmount : rate.amount,
        costRate,
        cost,
      };
    },
  };
}
