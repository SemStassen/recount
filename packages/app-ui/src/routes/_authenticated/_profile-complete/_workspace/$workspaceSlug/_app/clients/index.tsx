import { createFileRoute } from "@tanstack/react-router";

import { ClientsPage } from "#features/client/clients-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/clients/"
)({
  component: ClientsPage,
});
