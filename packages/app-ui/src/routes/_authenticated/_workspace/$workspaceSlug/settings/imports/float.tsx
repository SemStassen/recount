import { createFileRoute } from "@tanstack/react-router";

import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { ImportAssistant } from "#features/integration/import-assistant.tsx";

import { SettingsContent } from "../-components/settings-content.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/imports/float"
)({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Import from Float">
          <ImportAssistant provider="float" providerLabel="Float" />
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
