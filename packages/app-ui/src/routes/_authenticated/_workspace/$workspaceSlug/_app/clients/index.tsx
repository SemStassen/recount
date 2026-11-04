import { createFileRoute } from "@tanstack/react-router";

import { ClientsPage } from "#features/clients/clients-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/clients/"
)({
  component: ClientsPage,
});
