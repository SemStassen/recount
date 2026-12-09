import { HourlyRateTarget } from "@recount/domain/billing";
import { getRouteApi } from "@tanstack/react-router";

import { getProjectQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AppPageContent } from "#components/app-page.tsx";
import { HourlyRateSchedule } from "#features/billing/hourly-rate-schedule.tsx";

const projectRoute = getRouteApi(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/projects/$projectId"
);

export function ProjectRatesPage() {
  const { projectId } = projectRoute.useParams();

  const project = useWorkspaceQuerySuspense((workspaceId) =>
    getProjectQuery(workspaceId, { id: projectId })
  );

  return (
    <AppPageContent width="narrow">
      <HourlyRateSchedule
        target={HourlyRateTarget.cases.Project.make({ projectId: project.id })}
        clientId={project.clientId}
      />
    </AppPageContent>
  );
}
