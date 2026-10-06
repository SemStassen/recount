import { HexColor } from "@recount/kernel";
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

import { formatTimeWithMinutes } from "#lib/utils/date-time-format.ts";

import type { CalendarIntervalLayout } from "./calendar-interval-layout.ts";

interface CalendarEntryCardProps {
  readonly variant: "recorded" | "suggested";
  readonly layout: CalendarIntervalLayout;
  readonly entry: {
    readonly startedAt: DateTime.Utc;
    readonly stoppedAt: DateTime.Utc;
    readonly project: {
      readonly name: string;
      readonly color: HexColor;
    } | null;
  };
  readonly zone: DateTime.TimeZone;
  readonly disabled?: boolean;
  readonly onClick: () => void;
}

export function CalendarEntryCard({
  variant,
  layout,
  entry: { startedAt, stoppedAt, project },
  zone,
  disabled,
  onClick,
}: CalendarEntryCardProps) {
  const startTime = formatTimeWithMinutes(DateTime.setZone(startedAt, zone));
  const endTime = formatTimeWithMinutes(DateTime.setZone(stoppedAt, zone));
  const projectName = project?.name ?? "Unassigned";
  const isSuggested = variant === "suggested";

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={`${isSuggested ? "Review suggested time entry" : "Edit time entry"}: ${projectName}, ${startTime}–${endTime}`}
      {...stylex.props(
        styles.root,
        styles.position(layout.top, layout.height, layout.left, layout.width),
        isSuggested && styles.suggested
      )}
    >
      {isSuggested ? null : (
        <span
          {...stylex.props(
            styles.handle(project?.color ?? HexColor.make("#ff0000"))
          )}
        />
      )}
      <span
        {...stylex.props(
          styles.content,
          isSuggested && styles.suggestedContent
        )}
      >
        <span {...stylex.props(styles.title)}>{projectName}</span>
        <span
          {...stylex.props(styles.time, !isSuggested && styles.recordedTime)}
        >
          <span>{startTime}</span>
          {isSuggested ? "–" : "-"}
          <span>{endTime}</span>
        </span>
        {isSuggested ? <span>Suggested</span> : null}
      </span>
    </button>
  );
}

const styles = stylex.create({
  root: {
    borderColor: colorVars.border,
    borderRadius: radiusVars.md,
    borderStyle: "solid",
    borderWidth: 1,
    overflow: "hidden",
    backgroundColor: colorVars.card,
    color: colorVars.foreground,
    cursor: "pointer",
    display: "flex",
    opacity: { default: null, ":disabled": 0.6 },
    outlineColor: colorVars.ring,
    outlineOffset: 2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    position: "absolute",
    textAlign: "start",
    marginRight: spacingVars[1.5],
  },
  position: (top: string, height: string, left: string, width: string) => ({
    height,
    left,
    maxHeight: `calc(100% - ${top})`,
    minHeight: `min(20px, calc(100% - ${top}))`,
    right: `calc(100% - ${left} - ${width})`,
    top,
  }),
  suggested: {
    borderColor: colorVars.mutedForeground,
    borderStyle: "dashed",
    backgroundColor: { default: colorVars.muted, ":hover": colorVars.accent },
    flexDirection: "column",
  },
  handle: (color: HexColor) => ({
    backgroundColor: color,
    flexShrink: 0,
    width: 4,
  }),
  content: {
    padding: spacingVars[1],
    gap: spacingVars[0.5],
    color: colorVars.mutedForeground,
    display: "flex",
    flexDirection: "column",
    fontSize: fontSizeVars.xs,
    minWidth: 0,
  },
  suggestedContent: {
    padding: spacingVars[2],
  },
  title: {
    overflow: "hidden",
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  time: {
    whiteSpace: "nowrap",
  },
  recordedTime: {
    gap: spacingVars[1],
    display: "flex",
    fontFamily: fontFamilyVars.monospace,
  },
});
