import { useAtomSet } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/modules/time-tracking";
import {
  colorVars,
  fontFamilyVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";

import { formatTime } from "#lib/utils/date-time-format.ts";
import { timeEntryPanelAtom } from "#routes/_app/_ready/$workspaceSlug/-components/time-entry-panel.tsx";

import type { DayViewEntryLayout } from "./day-view-entry-layout.ts";

interface CalendarEntryCardProps {
  entry: CompletedTimeEntry;
  layout: DayViewEntryLayout;
  project: {
    name: string;
  } | null;
  calendarZone: DateTime.TimeZone;
}

export function CalendarEntryCard({
  entry,
  layout,
  project,
  calendarZone,
}: CalendarEntryCardProps) {
  const setTimeEntryPanel = useAtomSet(timeEntryPanelAtom);

  const handleOpen = () => {
    setTimeEntryPanel({ mode: "update", timeEntry: entry });
  };

  return (
    <button
      type="button"
      onClick={handleOpen}
      style={{
        top: layout.top,
        height: layout.height,
        left: layout.left,
        width: layout.width,
      }}
      {...stylex.props(styles.root)}
    >
      <div {...stylex.props(styles.title)}>
        {project ? project.name : "Unassigned"}
      </div>
      <div {...stylex.props(styles.time)}>
        <span>
          {formatTime(DateTime.setZone(layout.startUtc, calendarZone))}
        </span>
        -
        <span>{formatTime(DateTime.setZone(layout.endUtc, calendarZone))}</span>
      </div>
    </button>
  );
}

const styles = stylex.create({
  root: {
    padding: spacingVars[1],
    borderColor: colorVars.border,
    borderRadius: radiusVars.md,
    borderStyle: "solid",
    borderWidth: 1,
    gap: spacingVars[0.5],
    overflow: "hidden",
    backgroundColor: colorVars.card,
    display: "flex",
    flexDirection: "column",
    justifyContent: "start",
    position: "absolute",
    borderLeftColor: colorVars.primary,
    borderLeftWidth: 4,
    minHeight: 20,
  },
  title: {
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    textAlign: "start",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  time: {
    gap: spacingVars[1],
    color: colorVars.mutedForeground,
    display: "flex",
    fontFamily: fontFamilyVars.monospace,
    fontSize: fontSizeVars.xs,
    whiteSpace: "nowrap",
  },
});
