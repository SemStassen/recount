import { createFileRoute } from "@tanstack/react-router";
import { Schema } from "effect";

import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { OauthConsentPage } from "#features/oauth/oauth-consent-page.tsx";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/oauth/consent"
)({
  validateSearch: Schema.toStandardSchemaV1(
    Schema.Struct({
      client_id: Schema.optional(Schema.String),
      redirect_uri: Schema.optional(Schema.String),
      scope: Schema.optional(Schema.String),
    })
  ),
  loader: async () => {
    await preloadQueries(listWorkspacesQuery);
  },
  component: OauthConsentPage,
});
