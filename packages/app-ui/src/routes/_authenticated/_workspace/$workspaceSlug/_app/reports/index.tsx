import { createFileRoute } from "@tanstack/react-router";

import { ReportsPage } from "#features/reporting/reports-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/reports/"
)({
  component: ReportsPage,
});
