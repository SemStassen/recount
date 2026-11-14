import { createFileRoute } from "@tanstack/react-router";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { calendarTimeEntriesQuery } from "#features/time-entries/calendar-time-entries-query.ts";
import { TimeEntriesPage } from "#features/time-entries/time-entries-page.tsx";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/"
)({
  // Not awaited: the page shows its empty calendar while time entries load, and reports failures.
  loader: ({ context: { workspaceId } }) => {
    appRuntime.runFork(
      AtomRegistry.getResult(
        appAtomRegistry,
        calendarTimeEntriesQuery(workspaceId)
      ).pipe(Effect.ignore)
    );
  },
  component: TimeEntriesPage,
});
