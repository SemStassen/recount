import { useAtomValue, useAtomSet } from "@effect/atom-react";
import type { TimeEntryId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { createFileRoute } from "@tanstack/react-router";
import { DateTime, Exit } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import {
  deleteTimeEntryMutation,
  listTimeEntriesQuery,
} from "#/atoms/time-entry-atoms.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/")({
  component: RouteComponent,
});

function RouteComponent() {
  const { workspace } = Route.useRouteContext();

  const rpc = workspaceRpc(workspace.id);

  const timeEntries = useAtomValue(listTimeEntriesQuery(workspace.id)).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const deleteTimeEntry = useAtomSet(deleteTimeEntryMutation, {
    mode: "promiseExit",
  });

  const handleDeleteTimeEntry = async (id: TimeEntryId) => {
    const exit = await deleteTimeEntry({
      payload: {
        id,
      },
      headers: rpc.headers,
      reactivityKeys: rpc.reactivityKeys([]),
    });

    if (Exit.isFailure(exit)) {
      console.error("Failed to delete time entry");
    }
  };

  return (
    <div>
      <div>
        {timeEntries.length === 0 ? (
          <div>No time entries</div>
        ) : (
          <ul>
            {timeEntries.map((timeEntry) => (
              <li key={timeEntry.id}>
                <span>
                  {DateTime.formatLocal(timeEntry.startedAt)} -{" "}
                  {DateTime.formatLocal(timeEntry.stoppedAt)}
                </span>
                <span>{timeEntry.projectId}</span>
                <Button
                  onClick={async () => {
                    await handleDeleteTimeEntry(timeEntry.id);
                  }}
                >
                  <Icons.Close />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
