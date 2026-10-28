import { ImportSource } from "@recount/domain/integrations";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Option, Schema } from "effect";

import {
  AppPage,
  AppPageBackLink,
  AppPageContent,
} from "#components/app-page.tsx";
import { ImportAssistant } from "#features/integration/import-assistant/import-assistant.tsx";
import { importSourceDisplay } from "#features/integration/import-assistant/import-source-display.ts";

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
          <ImportAssistant source={source} />
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
