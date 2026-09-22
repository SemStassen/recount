import { useAtomValue, useAtomSet } from "@effect/atom-react";
import type { TimeEntryId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@recount/ui/table";
import { createFileRoute } from "@tanstack/react-router";
import { DateTime, Exit } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import {
  deleteTimeEntryMutation,
  listTimeEntriesQuery,
} from "#/atoms/time-entry-atoms.ts";
import { AppEmptyState } from "#/components/app-empty-state.tsx";
import { AppPage } from "#/components/app-page.tsx";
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
    <AppPage
      title="Time entries"
      description="Review recorded work across this workspace."
    >
      {timeEntries.length === 0 ? (
        <AppEmptyState
          title="No time entries yet"
          description="Start the timer to record your first work session."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>Project</TableHead>
              <TableHead aria-label="Actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {timeEntries.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell>
                  {DateTime.formatLocal(entry.startedAt)} –{" "}
                  {DateTime.formatLocal(entry.stoppedAt)}
                </TableCell>
                <TableCell>{entry.projectId}</TableCell>
                <TableCell>
                  <Button
                    aria-label="Delete time entry"
                    size="icon-sm"
                    variant="ghost"
                    onClick={async () => {
                      await handleDeleteTimeEntry(entry.id);
                    }}
                  >
                    <Icons.Close />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </AppPage>
  );
}
