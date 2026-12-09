import { createFileRoute } from "@tanstack/react-router";

import { ClientRatesPage } from "#features/client/client-rates-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/clients/$clientId/rates"
)({
  component: ClientRatesPage,
});
