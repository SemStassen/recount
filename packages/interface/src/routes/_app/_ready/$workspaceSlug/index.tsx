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
} from "#/atoms/time-tracking.ts";
import {
  useWorkspaceAtomValue,
  useWorkspaceAtomSet,
} from "#/atoms/workspace-scope.tsx";
import { AppEmptyState } from "#/components/app-empty-state.tsx";
import {
  AppPageBreadcrumbs,
  AppPage,
  AppPageContent,
  AppPageHeader,
} from "#/components/app-page.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/")({
  component: RouteComponent,
});

function RouteComponent() {
  const timeEntries = useWorkspaceAtomValue(listTimeEntriesQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const deleteTimeEntry = useWorkspaceAtomSet(deleteTimeEntryMutation, {
    mode: "promiseExit",
  });

  const handleDeleteTimeEntry = async (id: TimeEntryId) => {
    const exit = await deleteTimeEntry({
      payload: {
        id,
      },
    });

    if (Exit.isFailure(exit)) {
      console.error("Failed to delete time entry");
    }
  };

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageBreadcrumbs>
          <span aria-current="page">Time entries</span>
        </AppPageBreadcrumbs>
      </AppPageHeader>
      <AppPageContent size="full">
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
      </AppPageContent>
    </AppPage>
  );
}
