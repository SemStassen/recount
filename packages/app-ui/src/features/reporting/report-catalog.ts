import type { Activity } from "@recount/domain/activity";
import { effectiveHourlyRate } from "@recount/domain/billing";
import type { CurrencyCode, HourlyRate } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import type { Workspace } from "@recount/domain/workspace";
import type { ActivityId, ProjectId } from "@recount/kernel";

import type { ProjectView } from "#atoms/projects.ts";

export interface Classification {
  readonly project: ProjectView | undefined;
  readonly client: Client | undefined;
  readonly activity: Activity | undefined;
  readonly isBillable: boolean;
  readonly hourlyRate: HourlyRate | null;
}

export interface ReportCatalog {
  readonly currency: CurrencyCode;
  readonly classify: (assignment: {
    readonly projectId: ProjectId | null;
    readonly activityId: ActivityId | null;
  }) => Classification;
}

export function makeReportCatalog({
  workspace,
  projects,
  clients,
  activities,
}: {
  readonly workspace: Workspace;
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
    currency: workspace.currency,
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
        hourlyRate: effectiveHourlyRate({ workspace, client, project }),
      };
    },
  };
}
