import { createFileRoute } from "@tanstack/react-router";

import { AppEmptyState } from "#components/app-empty-state.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { useAppHost } from "#host/app-host.tsx";

import { SettingsContent } from "../-components/settings-content.tsx";
import { DailyReviewSettings } from "./-components/daily-review-settings.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/daily-review/"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { workSuggestions } = useAppHost();

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Daily review">
          {workSuggestions.kind === "supported" ? (
            <DailyReviewSettings operations={workSuggestions.operations} />
          ) : (
            <AppEmptyState
              title="Daily review not available"
              description="Download our desktop app"
            />
          )}
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
