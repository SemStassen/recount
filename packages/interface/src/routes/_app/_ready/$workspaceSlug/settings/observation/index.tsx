import { createFileRoute } from "@tanstack/react-router";

import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPage,
  AppPageBreadcrumbs,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { useAppPlatform } from "#platform/app-platform.tsx";

import { TrackerControls } from "./-components/tracker-controls.tsx";

export const Route = createFileRoute(
  "/_app/_ready/$workspaceSlug/settings/observation/"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { screenObservation } = useAppPlatform();

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppPageBreadcrumbs>
            <span aria-current="page">Observation</span>
          </AppPageBreadcrumbs>
        </AppPageHeaderStart>
      </AppPageHeader>
      <AppPageContent size="container">
        {screenObservation.kind === "supported" ? (
          <TrackerControls />
        ) : (
          <AppEmptyState
            title="Screen observation not available"
            description="Download our desktop app"
          />
        )}
      </AppPageContent>
    </AppPage>
  );
}
