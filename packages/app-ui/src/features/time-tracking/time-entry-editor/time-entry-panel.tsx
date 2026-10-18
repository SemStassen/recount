import { useAtom } from "@effect/atom-react";
import type { TimeEntryId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { useToastManager } from "@recount/ui/toast";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Exit } from "effect";

import { deleteTimeEntryMutation } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";

import { CreateTimeEntryForm } from "./create-time-entry-form.tsx";
import { timeEntryPanelAtom } from "./time-entry-panel-state.ts";
import { UpdateTimeEntryForm } from "./update-time-entry-form.tsx";
import { useTimeEntryWritePending } from "./use-time-entry-write-pending.ts";

export function TimeEntryPanel() {
  const toastManager = useToastManager();

  const [panel, setPanel] = useAtom(timeEntryPanelAtom);
  const isWritePending = useTimeEntryWritePending();

  const deleteTimeEntry = useWorkspaceAtomSet(deleteTimeEntryMutation, {
    mode: "promiseExit",
  });

  if (panel.kind === "closed") {
    return null;
  }

  const handleDelete = async (id: TimeEntryId) => {
    if (isWritePending) {
      return;
    }

    const exit = await deleteTimeEntry({ payload: { id } });

    Exit.match(exit, {
      onSuccess: () => {
        setPanel((current) =>
          current === panel ? { kind: "closed" } : current
        );
      },
      onFailure: () => {
        toastManager.add({
          type: "error",
          title: "Couldn't delete time entry",
        });
      },
    });
  };

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.header)}>
        <h2 {...stylex.props(styles.heading)}>
          {
            {
              create: "New time entry",
              update: "Update time entry",
              suggestion: "Confirm suggestion",
            }[panel.kind]
          }
        </h2>
        <Menu>
          <MenuTrigger
            render={
              <Button variant="ghost">
                <Icons.DotsVertical />
              </Button>
            }
          />
          <MenuContent>
            <MenuItem
              onClick={() => {
                setPanel({ kind: "closed" });
              }}
            >
              <Icons.Close />
              Close
            </MenuItem>
            {panel.kind === "update" && (
              <MenuItem
                disabled={isWritePending}
                onClick={() => {
                  void handleDelete(panel.timeEntry.id);
                }}
              >
                <Icons.Delete /> Delete
              </MenuItem>
            )}
          </MenuContent>
        </Menu>
      </div>
      {panel.kind === "create" && (
        <CreateTimeEntryForm
          key={
            panel.selectionId ??
            `${panel.day.epochMilliseconds}:${panel.initialValues?.startedAt ?? ""}:${panel.initialValues?.stoppedAt ?? ""}`
          }
          day={
            panel.previewInterval
              ? DateTime.setZone(
                  DateTime.makeUnsafe(panel.previewInterval.startedAt),
                  panel.day.zone
                )
              : panel.day
          }
          initialValues={panel.initialValues}
          interval={panel.previewInterval}
          onIntervalChange={(previewInterval) => {
            setPanel((current) =>
              current.kind === "create" &&
              current.initialValues === panel.initialValues &&
              current.day === panel.day &&
              current.previewId &&
              (current.previewInterval?.startedAt !==
                previewInterval.startedAt ||
                current.previewInterval?.stoppedAt !==
                  previewInterval.stoppedAt)
                ? { ...current, previewInterval }
                : current
            );
          }}
          onSuccess={() => {
            setPanel((current) =>
              current.kind === "create" &&
              current.initialValues === panel.initialValues &&
              current.day === panel.day
                ? { ...current, previewId: null }
                : current
            );
          }}
        />
      )}
      {panel.kind === "update" && (
        <UpdateTimeEntryForm
          key={panel.timeEntry.id}
          day={DateTime.setZone(
            panel.previewInterval
              ? DateTime.makeUnsafe(panel.previewInterval.startedAt)
              : panel.timeEntry.startedAt,
            panel.zone
          )}
          timeEntry={panel.timeEntry}
          interval={panel.previewInterval}
          onIntervalChange={(previewInterval) => {
            setPanel((current) =>
              current.kind === "update" &&
              current.timeEntry.id === panel.timeEntry.id &&
              (current.previewInterval?.startedAt !==
                previewInterval.startedAt ||
                current.previewInterval?.stoppedAt !==
                  previewInterval.stoppedAt)
                ? { ...current, previewInterval }
                : current
            );
          }}
          onSuccess={(timeEntry) => {
            setPanel((current) =>
              current.kind === "update" && current.timeEntry.id === timeEntry.id
                ? {
                    ...current,
                    timeEntry,
                    previewInterval: {
                      startedAt: timeEntry.startedAt.epochMilliseconds,
                      stoppedAt: timeEntry.stoppedAt.epochMilliseconds,
                    },
                  }
                : current
            );
          }}
        />
      )}
      {panel.kind === "suggestion" && (
        <CreateTimeEntryForm
          key={panel.suggestion.id}
          day={DateTime.setZone(
            DateTime.makeUnsafe(panel.suggestion.start),
            panel.zone
          )}
          initialValues={{
            startedAt: panel.suggestion.start,
            stoppedAt: panel.suggestion.end,
            projectId: panel.suggestion.projectId,
            activityId: panel.suggestion.activityId,
          }}
        />
      )}
    </div>
  );
}

const styles = stylex.create({
  root: {
    padding: $spacing[4],
    flexShrink: 0,
    borderLeftColor: $color.border,
    borderLeftStyle: "solid",
    borderLeftWidth: 1,
    overflowY: "auto",
    width: "360px",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
  },
  heading: {
    fontSize: $fontSize.xl,
    fontWeight: $fontWeight.medium,
  },
});
