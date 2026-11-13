import { createFileRoute } from "@tanstack/react-router";

import { TimeEntriesPage } from "#features/time-entries/time-entries-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/"
)({
  component: TimeEntriesPage,
});
