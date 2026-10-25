import type { Activity } from "@recount/domain/activity";
import type { Client } from "@recount/domain/client";
import type { ActivityId, ProjectId } from "@recount/kernel";

import type { ProjectView } from "#atoms/projects.ts";

export interface Classification {
  readonly project: ProjectView | undefined;
  readonly client: Client | undefined;
  readonly activity: Activity | undefined;
  readonly isBillable: boolean;
}

export interface ReportCatalog {
  readonly classify: (assignment: {
    readonly projectId: ProjectId | null;
    readonly activityId: ActivityId | null;
  }) => Classification;
}

export function createReportCatalog({
  projects,
  clients,
  activities,
}: {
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
    classify: ({ projectId, activityId }) => {
      const project =
        projectId === null ? undefined : projectsById.get(projectId);

      return {
        project,
        client:
          project?.clientId == null
            ? undefined
            : clientsById.get(project.clientId),
        activity:
          activityId === null ? undefined : activitiesById.get(activityId),
        isBillable: project?.isBillable ?? false,
      };
    },
  };
}
