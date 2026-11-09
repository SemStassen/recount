import { getRouteApi } from "@tanstack/react-router";

import {
  AppPage,
  AppPageBackLink,
  AppPageContent,
} from "#components/app-page.tsx";
import { ImportAssistant } from "#features/settings/imports/import-assistant/import-assistant.tsx";
import { importSources } from "#features/settings/imports/import-assistant/import-sources.ts";
import { SettingsContent } from "#features/settings/settings-content.tsx";

const importSourceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/imports/$source"
);

export function ImportSourcePage() {
  const { source } = importSourceRoute.useParams();

  return (
    <AppPage>
      <AppPageBackLink>Imports</AppPageBackLink>
      <AppPageContent width="narrow">
        <SettingsContent title={`Import from ${importSources[source].label}`}>
          <ImportAssistant source={source} />
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
