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
import { Atom } from "effect/unstable/reactivity";

import { CreateTimeEntryForm } from "#features/time-tracking/create-time-entry-form.tsx";
import { UpdateTimeEntryForm } from "#features/time-tracking/update-time-entry-form.tsx";

type TimeEntryPanelState =
  | { mode: "closed" }
  | { mode: "create" }
  | { mode: "update"; timeEntry: CompletedTimeEntry };

export const timeEntryPanelAtom = Atom.make<TimeEntryPanelState>({
  mode: "closed",
});

export function TimeEntryPanel() {
  const [timeEntryPanel, setTimeEntryPanel] = useAtom(timeEntryPanelAtom);

  if (timeEntryPanel.mode === "closed") {
    return null;
  }

  const handlePanelClose = () => {
    setTimeEntryPanel({ mode: "closed" });
  };

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.header)}>
        <h2 {...stylex.props(styles.heading)}>
          {timeEntryPanel.mode === "create"
            ? "New time entry"
            : "Update time entry"}
        </h2>
        <Button variant="ghost" onClick={handlePanelClose}>
          <Icons.Close />
        </Button>
      </div>
      {timeEntryPanel.mode === "create" ? (
        <CreateTimeEntryForm />
      ) : (
        <UpdateTimeEntryForm timeEntry={timeEntryPanel.timeEntry} />
      )}
    </div>
  );
}

const styles = stylex.create({
  root: {
    padding: spacingVars[4],
    borderLeftColor: colorVars.border,
    borderLeftStyle: "solid",
    borderLeftWidth: 1,
    width: "360px",
  },
  header: {
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  heading: {
    fontSize: fontSizeVars.xl,
    fontWeight: fontWeightVars.medium,
  },
});
