import type { Activity } from "@recount/domain/activity";
import { billableAmount, effectiveHourlyRate } from "@recount/domain/billing";
import type { CurrencyCode, HourlyRateAmount } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { BigDecimal, DateTime } from "effect";
import type { Duration } from "effect";

import type { BillingView } from "#atoms/billing.ts";
import type { ProjectView } from "#atoms/projects.ts";

export interface Classification {
  readonly project: ProjectView | undefined;
  readonly client: Client | undefined;
  readonly activity: Activity | undefined;
  readonly isBillable: boolean;
  readonly duration: Duration.Duration;
  /** Null when the time is not billable or no rate applies. */
  readonly hourlyRate: HourlyRateAmount | null;
  /** Zero when `hourlyRate` is null. */
  readonly billableAmount: BigDecimal.BigDecimal;
}

export interface ReportCatalog {
  readonly currency: CurrencyCode;
  readonly classify: (timeEntry: CompletedTimeEntry) => Classification;
}

export function makeReportCatalog({
  billing,
  projects,
  clients,
  activities,
}: {
  readonly billing: BillingView;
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
    currency: billing.settings.currency,
    classify: ({ projectId, activityId, startedAt, stoppedAt }) => {
      const project =
        projectId === null ? undefined : projectsById.get(projectId);

      const client =
        project?.clientId == null
          ? undefined
          : clientsById.get(project.clientId);

      const duration = DateTime.distance(startedAt, stoppedAt);

      const hourlyRate =
        project?.isBillable === true
          ? effectiveHourlyRate(billing.hourlyRates, {
              projectId,
              clientId: project.clientId,
            })
          : null;

      return {
        project,
        client,
        activity:
          activityId === null ? undefined : activitiesById.get(activityId),
        isBillable: project?.isBillable ?? false,
        duration,
        hourlyRate,
        billableAmount:
          hourlyRate === null
            ? BigDecimal.fromBigInt(0n)
            : billableAmount(duration, hourlyRate, billing.settings.currency),
      };
    },
  };
}
