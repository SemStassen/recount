import { createFileRoute } from "@tanstack/react-router";

import { AppEmptyState } from "#components/app-empty-state.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { useAppPlatform } from "#platform/app-platform.tsx";

import { SettingsContent } from "../-components/settings-content.tsx";
import { CaptureControls } from "./-components/capture-controls.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/recorder/"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { recordedActivity } = useAppPlatform();

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Recorded Activity">
          {recordedActivity.kind === "supported" ? (
            <CaptureControls />
          ) : (
            <AppEmptyState
              title="Recorded Activity not available"
              description="Download our desktop app"
            />
          )}
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
