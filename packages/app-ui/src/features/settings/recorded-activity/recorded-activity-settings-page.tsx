import { AppEmptyState } from "#components/app-empty-state.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import { useAppHost } from "#host/app-host.tsx";

import { AgentActivitySettingsSection } from "./agent-activity-settings-section.tsx";
import { CaptureControls } from "./capture-controls.tsx";
import { DailyReviewSettingsSection } from "./daily-review-settings-section.tsx";

export function RecordedActivitySettingsPage() {
  const { recordedActivity, dailyReview, agentActivity } = useAppHost();

  const hasDesktopSupport =
    recordedActivity.kind === "supported" || agentActivity.kind === "supported";

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Recorded activity">
          {hasDesktopSupport ? (
            <>
              {recordedActivity.kind === "supported" && <CaptureControls />}
              {dailyReview.kind === "supported" && (
                <DailyReviewSettingsSection
                  operations={dailyReview.operations}
                />
              )}
              {agentActivity.kind === "supported" && (
                <AgentActivitySettingsSection
                  operations={agentActivity.operations}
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
