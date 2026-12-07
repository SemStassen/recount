import { createFileRoute } from "@tanstack/react-router";

import { listViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { ReportsPage } from "#features/reports/reports-page.tsx";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/reports/"
)({
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(listViewableProjectBurnsQuery(workspaceId));
  },
  component: ReportsPage,
});
