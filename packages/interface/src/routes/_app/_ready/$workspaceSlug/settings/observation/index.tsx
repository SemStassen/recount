import { createFileRoute } from "@tanstack/react-router";

import { AppEmptyState } from "#components/app-empty-state.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { useAppPlatform } from "#platform/app-platform.tsx";

import { SettingsContent } from "../-components/settings-content.tsx";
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
      <AppPageContent size="container">
        <SettingsContent title="Observation">
          {screenObservation.kind === "supported" ? (
            <TrackerControls />
          ) : (
            <AppEmptyState
              title="Screen observation not available"
              description="Download our desktop app"
            />
          )}
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
