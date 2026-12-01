import { createFileRoute } from "@tanstack/react-router";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { calendarTimeEntriesQuery } from "#features/time-entry/calendar-time-entries-query.ts";
import { TimeEntriesPage } from "#features/time-entry/time-entries-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/"
)({
  // Not awaited: the page shows its empty calendar while time entries load, and reports failures.
  loader: ({ context: { workspaceId } }) => {
    AtomRegistry.getResult(
      appAtomRegistry,
      calendarTimeEntriesQuery(workspaceId)
    ).pipe(Effect.ignore, Effect.runFork);
  },
  component: TimeEntriesPage,
});
