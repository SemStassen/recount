import { ImportSource } from "@recount/domain/connector";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { Option, Schema } from "effect";

import { ImportSourcePage } from "#features/settings/imports/import-source-page.tsx";
import { hasWorkspacePermission } from "#lib/workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/imports/$source"
)({
  params: {
    parse: (params) =>
      Schema.decodeUnknownOption(Schema.Struct({ source: ImportSource }))(
        params
      ).pipe(Option.getOrThrowWith(() => notFound())),
  },
  beforeLoad: async ({ context: { workspaceId }, params }) => {
    const isAllowed = await hasWorkspacePermission(
      workspaceId,
      "manageImports"
    );

    if (!isAllowed) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({ to: "/$workspaceSlug/settings", params, replace: true });
    }
  },
  component: ImportSourcePage,
});
