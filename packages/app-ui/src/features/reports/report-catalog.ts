import type { Activity } from "@recount/domain/activity";
import {
  amountAtHourlyRate,
  effectiveHourlyRate,
} from "@recount/domain/billing";
import type { CurrencyCode, HourlyRateAmount } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import type { TimeEntry } from "@recount/domain/time-entry";
import type { BillingView } from "@recount/protocol/rpc/billing";
import type { ProjectView } from "@recount/protocol/rpc/project";
import { BigDecimal, DateTime, Option } from "effect";
import type { Duration } from "effect";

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
}

export interface ReportCatalog {
  /** None when the Workspace Member may not see rates and amounts. */
  readonly currency: Option.Option<CurrencyCode>;
  readonly classify: (timeEntry: TimeEntry) => Classification;
}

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
    classify: ({ projectId, activityId, interval }) => {
      const project =
        projectId === null ? undefined : projectsById.get(projectId);

      const client =
        project?.clientId == null
          ? undefined
          : clientsById.get(project.clientId);

      const duration = DateTime.distance(interval.start, interval.end);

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
            amount: amountAtHourlyRate(duration, hourlyRate, settings.currency),
          };
        },
      });

      return {
        project,
        client,
        activity:
          activityId === null ? undefined : activitiesById.get(activityId),
        isBillable: project?.isBillable ?? false,
        duration,
        hourlyRate: rate === null ? null : rate.hourlyRate,
        billableAmount: rate === null ? BigDecimal.fromBigInt(0n) : rate.amount,
      };
    },
  };
}
