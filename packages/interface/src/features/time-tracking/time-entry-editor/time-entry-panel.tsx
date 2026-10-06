import { useAtom } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/modules/time-tracking";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";
import { Atom } from "effect/unstable/reactivity";

import type { WorkSuggestion } from "#platform/work-suggestions.ts";

import { CreateTimeEntryForm } from "./create-time-entry-form.tsx";
import { UpdateTimeEntryForm } from "./update-time-entry-form.tsx";

type TimeEntryPanelState =
  | { readonly kind: "closed" }
  | { readonly kind: "create" }
  | { readonly kind: "update"; readonly timeEntry: CompletedTimeEntry }
  | {
      readonly kind: "suggestion";
      readonly suggestion: WorkSuggestion;
    };

export const timeEntryPanelAtom = Atom.make<TimeEntryPanelState>({
  kind: "closed",
});

export function TimeEntryPanel({ day }: { readonly day: DateTime.Zoned }) {
  const [panel, setPanel] = useAtom(timeEntryPanelAtom);

  if (panel.kind === "closed") {
    return null;
  }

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
        <Button
          variant="ghost"
          onClick={() => {
            setPanel({ kind: "closed" });
          }}
        >
          <Icons.Close />
        </Button>
      </div>
      {panel.kind === "create" && <CreateTimeEntryForm day={day} />}
      {panel.kind === "update" && (
        <UpdateTimeEntryForm
          key={panel.timeEntry.id}
          day={day}
          timeEntry={panel.timeEntry}
        />
      )}
      {panel.kind === "suggestion" && (
        <CreateTimeEntryForm
          day={day}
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
    padding: spacingVars[4],
    flexShrink: 0,
    borderLeftColor: colorVars.border,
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
    fontSize: fontSizeVars.xl,
    fontWeight: fontWeightVars.medium,
  },
});
