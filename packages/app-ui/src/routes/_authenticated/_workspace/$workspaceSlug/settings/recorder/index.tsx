import { Button } from "@recount/ui/button";
import { createFileRoute } from "@tanstack/react-router";

import { AppEmptyState } from "#components/app-empty-state.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { useAppHost } from "#host/app-host.tsx";
import { desktopDownloadUrl } from "#lib/desktop-download.ts";

import { SettingsContent } from "../-components/settings-content.tsx";
import { CaptureControls } from "./-components/capture-controls.tsx";
import { DailyReviewSettings } from "./-components/daily-review-settings.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/recorder/"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { recordedActivity, workSuggestions } = useAppHost();

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Recorded Activity">
          {recordedActivity.kind === "supported" ? (
            <>
              <CaptureControls />
              {workSuggestions.kind === "supported" && (
                <DailyReviewSettings operations={workSuggestions.operations} />
              )}
            </>
          ) : (
            <AppEmptyState
              title="Recorded Activity not available"
              description="Recorded Activity runs in the Recount app for Mac."
              actions={
                <Button
                  render={<a href={desktopDownloadUrl}>Download for Mac</a>}
                  nativeButton={false}
                />
              }
            />
          )}
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
