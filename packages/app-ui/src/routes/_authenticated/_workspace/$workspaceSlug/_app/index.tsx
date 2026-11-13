import { createFileRoute } from "@tanstack/react-router";
import { Effect } from "effect";

import { TimeEntriesPage } from "#features/time-entries/time-entries-page.tsx";
import { preloadCalendarTimeEntries } from "#features/time-entries/use-calendar-time-entries-query.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/"
)({
  // Not awaited: the page shows its empty calendar while time entries load, and reports failures.
  loader: ({ context: { workspaceId } }) => {
    appRuntime.runFork(
      preloadCalendarTimeEntries(workspaceId).pipe(Effect.ignore)
    );
  },
  component: TimeEntriesPage,
});
