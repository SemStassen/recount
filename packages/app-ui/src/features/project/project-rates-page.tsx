import { HourlyRateTarget } from "@recount/domain/billing";
import { getRouteApi } from "@tanstack/react-router";

import { getProjectQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AppPage } from "#components/app-page.tsx";
import { HourlyRateSchedule } from "#features/billing/hourly-rate-schedule.tsx";

import { ProjectPageHeader } from "./project-page-header.tsx";

const projectRoute = getRouteApi(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/projects/$projectId"
);

export function ProjectRatesPage() {
  const { projectId } = projectRoute.useParams();

  const project = useWorkspaceQuerySuspense((workspaceId) =>
    getProjectQuery(workspaceId, { id: projectId })
  );

  const target = HourlyRateTarget.cases.Project.make({ projectId: project.id });

  return (
    <AppPage>
      <ProjectPageHeader />
      <HourlyRateSchedule target={target} clientId={project.clientId} />
    </AppPage>
  );
}
