import { ImportSource } from "@recount/domain/integrations";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Match, Option, Schema } from "effect";

import {
  AppPage,
  AppPageBackLink,
  AppPageContent,
} from "#components/app-page.tsx";
import { EarlyImportAssistant } from "#features/import/import-assistant/early-import-assistant.tsx";
import { FloatImportAssistant } from "#features/import/import-assistant/float-import-assistant.tsx";
import { HarvestImportAssistant } from "#features/import/import-assistant/harvest-import-assistant.tsx";
import { importSourceDisplay } from "#features/import/import-assistant/import-source-display.ts";
import { TogglImportAssistant } from "#features/import/import-assistant/toggl-import-assistant.tsx";

import { SettingsContent } from "../-components/settings-content.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/imports/$source"
)({
  params: {
    parse: (params) =>
      Schema.decodeUnknownOption(Schema.Struct({ source: ImportSource }))(
        params
      ).pipe(Option.getOrThrowWith(() => notFound())),
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { source } = Route.useParams();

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
