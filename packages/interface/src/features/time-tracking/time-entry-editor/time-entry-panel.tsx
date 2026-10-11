import { useAtom } from "@effect/atom-react";
import type { TimeEntryId } from "@recount/kernel";
import type { CompletedTimeEntry } from "@recount/modules/time-tracking";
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
import { Atom } from "effect/reactivity";

import { deleteTimeEntryMutation } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import type { WorkSuggestion } from "#platform/work-suggestions.ts";

import { CreateTimeEntryForm } from "./create-time-entry-form.tsx";
import { UpdateTimeEntryForm } from "./update-time-entry-form.tsx";

type TimeEntryPanelState =
  | { readonly kind: "closed" }
  | { readonly kind: "create"; readonly day: DateTime.Zoned }
  | {
      readonly kind: "update";
      readonly timeEntry: CompletedTimeEntry;
      readonly zone: DateTime.TimeZone;
    }
  | {
      readonly kind: "suggestion";
      readonly suggestion: WorkSuggestion;
      readonly zone: DateTime.TimeZone;
    };

export const timeEntryPanelAtom = Atom.make<TimeEntryPanelState>({
  kind: "closed",
});

export function TimeEntryPanel() {
  const toastManager = useToastManager();

  const [panel, setPanel] = useAtom(timeEntryPanelAtom);

  const deleteTimeEntry = useWorkspaceAtomSet(deleteTimeEntryMutation, {
    mode: "promiseExit",
  });

  if (panel.kind === "closed") {
    return null;
  }

  const handleDelete = async (id: TimeEntryId) => {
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
      {panel.kind === "create" && <CreateTimeEntryForm day={panel.day} />}
      {panel.kind === "update" && (
        <UpdateTimeEntryForm
          key={panel.timeEntry.id}
          day={DateTime.setZone(panel.timeEntry.startedAt, panel.zone)}
          timeEntry={panel.timeEntry}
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
