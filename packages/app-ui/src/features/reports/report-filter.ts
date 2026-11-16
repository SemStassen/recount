import type { TimeEntry } from "@recount/domain/time-entry";
import type { ClientId, ProjectId, WorkspaceMemberId } from "@recount/kernel";

/** An empty list matches everything. */
export interface ReportFilter {
  readonly workspaceMemberIds: ReadonlyArray<WorkspaceMemberId>;
  readonly clientIds: ReadonlyArray<ClientId>;
  readonly projectIds: ReadonlyArray<ProjectId>;
}

export const noReportFilter: ReportFilter = {
  workspaceMemberIds: [],
  clientIds: [],
  projectIds: [],
};

export function isReportFiltered(filter: ReportFilter): boolean {
  return (
    filter.workspaceMemberIds.length > 0 ||
    filter.clientIds.length > 0 ||
    filter.projectIds.length > 0
  );
}

interface FilterableTime extends Pick<TimeEntry, "projectId"> {
  /** Null when the viewer may not see who logged the time. */
  readonly workspaceMemberId: WorkspaceMemberId | null;
  readonly isOwn: boolean;
}

/** Time without a visible Workspace Member is the viewer's when `isOwn` says so. */
export function matchesReportFilter(
  filter: ReportFilter,
  {
    selfWorkspaceMemberId,
    projects,
  }: {
    readonly selfWorkspaceMemberId: WorkspaceMemberId;
    readonly projects: ReadonlyArray<{
      readonly id: ProjectId;
      readonly clientId: ClientId | null;
    }>;
  }
) {
  const clientIdByProject = new Map(
    projects.map((project) => [project.id, project.clientId])
  );

  return (time: FilterableTime): boolean => {
    const workspaceMemberId =
      time.workspaceMemberId ?? (time.isOwn ? selfWorkspaceMemberId : null);

    if (
      filter.workspaceMemberIds.length > 0 &&
      (workspaceMemberId === null ||
        !filter.workspaceMemberIds.includes(workspaceMemberId))
    ) {
      return false;
    }

    if (
      filter.projectIds.length > 0 &&
      (time.projectId === null || !filter.projectIds.includes(time.projectId))
    ) {
      return false;
    }

    if (filter.clientIds.length === 0) {
      return true;
    }

    const clientId =
      time.projectId === null ? null : clientIdByProject.get(time.projectId);

    return clientId != null && filter.clientIds.includes(clientId);
  };
}
