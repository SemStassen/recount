import { getRouteApi } from "@tanstack/react-router";
import { Match } from "effect";

import {
  AppPage,
  AppPageBackLink,
  AppPageContent,
} from "#components/app-page.tsx";
import { EarlyImportAssistant } from "#features/settings/imports/import-assistant/early-import-assistant.tsx";
import { FloatImportAssistant } from "#features/settings/imports/import-assistant/float-import-assistant.tsx";
import { HarvestImportAssistant } from "#features/settings/imports/import-assistant/harvest-import-assistant.tsx";
import { importSourceDisplay } from "#features/settings/imports/import-assistant/import-source-display.ts";
import { TogglImportAssistant } from "#features/settings/imports/import-assistant/toggl-import-assistant.tsx";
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
        <SettingsContent
          title={`Import from ${importSourceDisplay[source].label}`}
        >
          {Match.value(source).pipe(
            Match.when("float", () => <FloatImportAssistant />),
            Match.when("early", () => <EarlyImportAssistant />),
            Match.when("toggl", () => <TogglImportAssistant />),
            Match.when("harvest", () => <HarvestImportAssistant />),
            Match.exhaustive
          )}
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
