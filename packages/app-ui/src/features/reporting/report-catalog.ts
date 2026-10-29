import type { Activity } from "@recount/domain/activity";
import { effectiveHourlyRate } from "@recount/domain/billing";
import type { CurrencyCode, HourlyRateAmount } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import type { ActivityId, ProjectId, WorkspaceMemberId } from "@recount/kernel";

import type { Billing } from "#atoms/billing.ts";
import type { ProjectView } from "#atoms/projects.ts";

export interface Classification {
  readonly project: ProjectView | undefined;
  readonly client: Client | undefined;
  readonly activity: Activity | undefined;
  readonly isBillable: boolean;
  readonly hourlyRate: HourlyRateAmount | null;
}

export interface ReportCatalog {
  readonly currency: CurrencyCode;
  readonly classify: (assignment: {
    readonly projectId: ProjectId | null;
    readonly activityId: ActivityId | null;
  }) => Classification;
}

/** Reports show the time of one Workspace Member, so their rates apply. */
export function makeReportCatalog({
  billing,
  workspaceMemberId,
  projects,
  clients,
  activities,
}: {
  readonly billing: Billing;
  readonly workspaceMemberId: WorkspaceMemberId;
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
    classify: ({ projectId, activityId }) => {
      const project =
        projectId === null ? undefined : projectsById.get(projectId);

      const client =
        project?.clientId == null
          ? undefined
          : clientsById.get(project.clientId);

      return {
        project,
        client,
        activity:
          activityId === null ? undefined : activitiesById.get(activityId),
        isBillable: project?.isBillable ?? false,
        hourlyRate: effectiveHourlyRate(billing.hourlyRates, {
          projectId,
          workspaceMemberId,
        }),
      };
    },
  };
}
