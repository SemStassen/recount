import type { Activity } from "@recount/domain/activity";
import { billableAmount, effectiveHourlyRate } from "@recount/domain/billing";
import type { CurrencyCode, HourlyRateAmount } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { BigDecimal, DateTime } from "effect";

import type { BillingView } from "#atoms/billing.ts";
import type { ProjectView } from "#atoms/projects.ts";
import { roundToCurrency } from "#lib/utils/money-format.ts";

export interface Classification {
  readonly project: ProjectView | undefined;
  readonly client: Client | undefined;
  readonly activity: Activity | undefined;
  readonly isBillable: boolean;
  /** Null when the time is not billable or no rate applies. */
  readonly billableRate: HourlyRateAmount | null;
  /** The entry's billable value, rounded to the currency. Reports add these up. */
  readonly amount: BigDecimal.BigDecimal;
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

      const billableRate =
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
        billableRate,
        amount:
          billableRate === null
            ? BigDecimal.fromBigInt(0n)
            : roundToCurrency(
                billableAmount(
                  DateTime.distance(startedAt, stoppedAt),
                  billableRate
                ),
                billing.settings.currency
              ),
      };
    },
  };
}
