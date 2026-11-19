import { AppEmptyState } from "#components/app-empty-state.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import { useAppHost } from "#host/app-host.tsx";

import { CaptureControls } from "./capture-controls.tsx";
import { DailyReviewSettingsSection } from "./daily-review-settings-section.tsx";

export function RecordedActivitySettingsPage() {
  const { recordedActivity, workSuggestions } = useAppHost();

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Recorded activity">
          {recordedActivity.kind === "supported" ? (
            <>
              <CaptureControls />
              {workSuggestions.kind === "supported" && (
                <DailyReviewSettingsSection
                  operations={workSuggestions.operations}
                />
              )}
            </>
          ) : (
            <AppEmptyState
              title="Recorded activity not available"
              description="Download our desktop app"
            />
          )}
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
