import { createFileRoute } from "@tanstack/react-router";

import { ClientDetailPage } from "#features/client/client-detail-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/clients/$clientId/"
)({
  component: ClientDetailPage,
});
