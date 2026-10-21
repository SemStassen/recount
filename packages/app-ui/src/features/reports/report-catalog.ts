import type { Activity } from "@recount/domain/activity";
import type { Client } from "@recount/domain/client";
import type { ActivityId, ClientId, ProjectId } from "@recount/kernel";

import type { ProjectView } from "#atoms/projects.ts";

/** The Workspace catalogs a report resolves names, Clients, and billability from. */
export interface ReportCatalog {
  readonly projects: ReadonlyMap<ProjectId, ProjectView>;
  readonly clients: ReadonlyMap<ClientId, Client>;
  readonly activities: ReadonlyMap<ActivityId, Activity>;
}

/**
 * The Project, its Client, and the Activity behind a Time Entry or total. Billability follows the
 * Project; time without a Project is not billable.
 */
export function resolveClassification(
  catalog: ReportCatalog,
  {
    projectId,
    activityId,
  }: {
    readonly projectId: ProjectId | null;
    readonly activityId: ActivityId | null;
  }
) {
  const project =
    projectId === null ? undefined : catalog.projects.get(projectId);

  const client =
    project === undefined || project.clientId === null
      ? undefined
      : catalog.clients.get(project.clientId);

  const activity =
    activityId === null ? undefined : catalog.activities.get(activityId);

  return {
    project,
    client,
    activity,
    isBillable: project?.isBillable ?? false,
  };
}
