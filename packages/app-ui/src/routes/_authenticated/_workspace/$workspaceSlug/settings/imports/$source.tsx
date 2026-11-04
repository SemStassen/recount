import { ImportSource } from "@recount/domain/integrations";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Option, Schema } from "effect";

import { ImportSourcePage } from "#features/settings/imports/import-source-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/imports/$source"
)({
  params: {
    parse: (params) =>
      Schema.decodeUnknownOption(Schema.Struct({ source: ImportSource }))(
        params
      ).pipe(Option.getOrThrowWith(() => notFound())),
  },
  component: ImportSourcePage,
});
