import type { TimeEntryId } from "@recount/kernel";
import { HexColor } from "@recount/kernel";
import { textStyles } from "@recount/ui/mixins.stylex";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { useCallback, useId, useState } from "react";

import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import {
  formatDuration,
  formatUtcOffset,
  formatTimeWithMinutes,
} from "#lib/utils/date-time-format.ts";

import { $calendarLayer } from "./calendar-layout.stylex.ts";
import { calendarEntryProps } from "./interaction/calendar-dom.ts";
import { makeCalendarEntrySurface } from "./layout/calendar-entry-surface.ts";
import type { CalendarIntervalLayoutPiece } from "./layout/calendar-interval-layout.ts";

const entryGapPropertyName = "--calendar-entry-gap";

// The card lightness stays in a narrow band per theme for readable text, and
// follows the Project color's lightness so white and black Projects differ.
// Hover moves light colors darker and dark colors lighter.
const tint = (color: HexColor, hoverShift: number) => {
  const shift = `${hoverShift} * sign(0.7 - l)`;

  return `light-dark(oklch(from ${color} calc(0.85 + l * 0.08 + ${shift}) min(c, 0.08) h), oklch(from ${color} calc(0.26 + l * 0.1 + ${shift}) min(c, 0.08) h))`;
};

interface CalendarEntryProps {
  readonly variant: "recorded" | "suggested" | "preview";
  readonly entryId?: TimeEntryId | undefined;
  readonly layoutPieces: ReadonlyArray<CalendarIntervalLayoutPiece>;
  readonly entry: {
    readonly startedAt: DateTime.Utc;
    readonly stoppedAt: DateTime.Utc;
    readonly project: {
      readonly name: string;
      readonly color: HexColor;
    } | null;
  };
  readonly zone: DateTime.TimeZone;
  readonly onClick?: (() => void) | undefined;
}

/** One entry identity and action, even when its visual interval has several pieces. */
export function CalendarEntry({
  variant,
  entryId,
  layoutPieces,
  entry: { startedAt, stoppedAt, project },
  zone,
  onClick,
}: CalendarEntryProps) {
  const { clockFormat } = useQuerySuspense(getUserPreferencesQuery);

  const [surfaceSize, setSurfaceSize] = useState({
    width: 0,
    height: 0,
    radius: 0,
    gap: 0,
  });

  const measureSurface = useCallback((element: HTMLButtonElement) => {
    const observer = new ResizeObserver(([size]) => {
      if (size) {
        const computedStyle = getComputedStyle(element);

        setSurfaceSize({
          width: size.contentRect.width,
          height: size.contentRect.height,
          radius: Number(computedStyle.borderTopLeftRadius.replace("px", "")),
          gap: Number(
            computedStyle
              .getPropertyValue(entryGapPropertyName)
              .replace("px", "")
          ),
        });
      }
    });

    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, []);

  const geometry = getEntryGeometry(layoutPieces, surfaceSize);

  if (!geometry) {
    return null;
  }

  const { surface, position } = geometry;

  const startZoned = DateTime.setZone(startedAt, zone);
  const endZoned = DateTime.setZone(stoppedAt, zone);
  const startTime = formatTimeWithMinutes(startZoned, clockFormat);
  const endTime = formatTimeWithMinutes(endZoned, clockFormat);
  const projectName = project?.name ?? "Unassigned";
  const color = project?.color ?? HexColor.make("#737373");
  const isSuggested = variant === "suggested";
  const isPreview = variant === "preview";
  const isSplit = layoutPieces.length > 1;

  const duration = formatDuration(DateTime.distance(startedAt, stoppedAt));

  // The end is exclusive: stopping at the transition does not cross it.
  const lastInstantZoned = DateTime.setZone(
    DateTime.makeUnsafe(
      Math.max(startedAt.epochMilliseconds, stoppedAt.epochMilliseconds - 1)
    ),
    zone
  );

  const hasOffsetTransition =
    DateTime.zonedOffset(startZoned) !== DateTime.zonedOffset(lastInstantZoned);

  const offsets = [...new Set(layoutPieces.map((piece) => piece.offset))];

  const description = `${projectName}, ${startTime}–${endTime}, ${duration}${isSplit ? `, ${offsets.map(formatUtcOffset).join(" / ")}` : ""}`;

  return (
    <button
      ref={surface ? measureSurface : undefined}
      type="button"
      tabIndex={isPreview ? -1 : undefined}
      {...calendarEntryProps(entryId, "move")}
      onClick={onClick}
      aria-label={`${isSuggested ? "Review suggested time entry" : "Edit time entry"}: ${description}`}
      title={description}
      {...stylex.props(
        styles.root,
        entryId !== undefined && styles.draggable,
        styles.position(
          position.topPercent,
          position.heightPercent,
          position.leftPercent,
          position.widthPercent
        ),
        styles.fill(color),
        isSuggested && styles.suggested,
        surface && styles.surfaceRoot,
        surface && stylex.defaultMarker(),
        isPreview && styles.preview
      )}
    >
      <EntrySurface surface={surface} isSuggested={isSuggested} color={color} />
      <EntryContent
        surface={surface}
        isSuggested={isSuggested}
        isSplit={isSplit}
        hasOffsetTransition={hasOffsetTransition}
        duration={duration}
        projectName={projectName}
        startTime={startTime}
        endTime={endTime}
      />
    </button>
  );
}

interface CalendarSurfaceSize {
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  readonly gap: number;
}

function getEntryGeometry(
  pieces: ReadonlyArray<CalendarIntervalLayoutPiece>,
  size: CalendarSurfaceSize
) {
  const [first] = pieces;

  if (!first) {
    return null;
  }

  if (pieces.length === 1) {
    return { surface: null, position: first };
  }

  const joined = makeCalendarEntrySurface(
    pieces,
    size.width > 0 ? (size.gap / size.width) * 100 : 0,
    {
      x: size.width > 0 ? (size.radius / size.width) * 100 : 0,
      y: size.height > 0 ? (size.radius / size.height) * 100 : 0,
    }
  );

  return { surface: joined.isRectangle ? null : joined, position: joined };
}

type CalendarEntrySurface = ReturnType<typeof makeCalendarEntrySurface>;

interface EntrySurfaceProps {
  readonly surface: CalendarEntrySurface | null;
  readonly isSuggested: boolean;
  readonly color: HexColor;
}

function EntrySurface({ surface, isSuggested, color }: EntrySurfaceProps) {
  const clipId = useId();

  if (!surface) {
    return isSuggested ? null : (
      <span {...stylex.props(styles.accent(color))} />
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      {...stylex.props(styles.surface)}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={surface.path} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <path
          d={surface.path}
          vectorEffect="non-scaling-stroke"
          {...stylex.props(
            styles.surfacePath,
            styles.surfaceFill(color),
            isSuggested && styles.surfacePathSuggested
          )}
        />
        {isSuggested ? null : (
          <path
            d={surface.accentPath}
            vectorEffect="non-scaling-stroke"
            {...stylex.props(styles.surfaceAccent(color))}
          />
        )}
      </g>
    </svg>
  );
}

interface EntryContentProps {
  readonly surface: CalendarEntrySurface | null;
  readonly isSuggested: boolean;
  readonly isSplit: boolean;
  readonly hasOffsetTransition: boolean;
  readonly duration: string;
  readonly projectName: string;
  readonly startTime: string;
  readonly endTime: string;
}

function EntryContent({
  surface,
  isSuggested,
  isSplit,
  hasOffsetTransition,
  duration,
  projectName,
  startTime,
  endTime,
}: EntryContentProps) {
  const isCompact = isSplit || hasOffsetTransition;

  return (
    <span
      {...stylex.props(
        styles.content,
        isSuggested && styles.suggestedContent,
        isCompact && styles.contentCompact,
        surface &&
          styles.contentPosition(
            surface.label.topPercent,
            surface.label.heightPercent,
            surface.label.leftPercent,
            surface.label.widthPercent
          )
      )}
    >
      <span {...stylex.props(styles.title, textStyles.truncate)}>
        {isSplit ? (
          <>{duration} total</>
        ) : (
          <>
            {projectName}
            {hasOffsetTransition ? <> · {duration}</> : null}
          </>
        )}
      </span>
      {isSplit ? (
        <span {...stylex.props(textStyles.truncate)}>{projectName}</span>
      ) : null}
      <span {...stylex.props(styles.time, !isSuggested && styles.recordedTime)}>
        <span>{startTime}</span>
        {isSuggested ? "–" : "-"}
        <span>{endTime}</span>
      </span>
      {isSuggested ? <span>Suggested</span> : null}
    </span>
  );
}

const styles = stylex.create({
  root: {
    "--calendar-entry-gap": $spacing[1.5],
    borderColor: "transparent",
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: 2,
    overflow: "hidden",
    color: $color.foreground,
    cursor: "pointer",
    display: "flex",
    outlineColor: $color.ring,
    outlineOffset: 2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    position: "absolute",
    textAlign: "start",
    marginRight: "var(--calendar-entry-gap)",
  },
  fill: (color: HexColor) => ({
    backgroundColor: {
      default: tint(color, 0),
      ":hover": tint(color, 0.05),
    },
  }),
  position: (
    topPercent: number,
    heightPercent: number,
    leftPercent: number,
    widthPercent: number
  ) => ({
    height: `${heightPercent}%`,
    left: `${leftPercent}%`,
    right: `calc(100% - ${leftPercent}% - ${widthPercent}%)`,
    top: `${topPercent}%`,
  }),
  draggable: {
    cursor: "grab",
    touchAction: "pan-y",
  },
  preview: {
    opacity: 0.85,
    zIndex: $calendarLayer.preview,
  },
  suggested: {
    borderColor: $color.mutedForeground,
    borderStyle: "dashed",
    backgroundColor: { default: $color.muted, ":hover": $color.accent },
  },
  surfaceRoot: {
    borderWidth: 0,
    overflow: "visible",
    backgroundColor: { default: "transparent", ":hover": "transparent" },
    outlineStyle: "none",
    pointerEvents: "none",
    zIndex: {
      default: null,
      ":focus-visible": $calendarLayer.raisedEntry,
      ":hover": $calendarLayer.raisedEntry,
    },
    marginRight: 0,
  },
  surface: {
    inset: 0,
    overflow: "visible",
    position: "absolute",
    height: "100%",
    width: "100%",
  },
  surfacePath: {
    stroke: {
      default: "transparent",
      [stylex.when.ancestor(":focus-visible")]: $color.ring,
    },
    strokeLinejoin: "round",
    strokeWidth: { default: 2, [stylex.when.ancestor(":focus-visible")]: 4 },
    pointerEvents: "visiblePainted",
  },
  surfacePathSuggested: {
    fill: {
      default: $color.muted,
      [stylex.when.ancestor(":hover")]: $color.accent,
    },
    stroke: {
      default: $color.mutedForeground,
      [stylex.when.ancestor(":focus-visible")]: $color.ring,
    },
    strokeDasharray: "4 3",
  },
  contentPosition: (
    topPercent: number,
    heightPercent: number,
    leftPercent: number,
    widthPercent: number
  ) => ({
    pointerEvents: "none",
    position: "absolute",
    height: `${heightPercent}%`,
    left: `${leftPercent}%`,
    paddingLeft: $spacing[2],
    top: `${topPercent}%`,
    width: `${widthPercent}%`,
  }),
  surfaceFill: (color: HexColor) => ({
    fill: {
      default: tint(color, 0),
      [stylex.when.ancestor(":hover")]: tint(color, 0.05),
    },
  }),
  surfaceAccent: (color: HexColor) => ({
    fill: "none",
    stroke: color,
    strokeWidth: 8,
    pointerEvents: "none",
  }),
  accent: (color: HexColor) => ({
    backgroundColor: color,
    flexShrink: 0,
    width: 4,
  }),
  content: {
    overflow: "hidden",
    paddingBlock: 1,
    paddingInline: $spacing[1.5],
    boxSizing: "border-box",
    color: $color.mutedForeground,
    display: "flex",
    flexDirection: "column",
    fontSize: $fontSize.xs,
    fontVariantNumeric: "tabular-nums",
    lineHeight: "16px",
    minWidth: 0,
  },
  suggestedContent: {
    padding: $spacing[2],
  },
  contentCompact: {
    paddingBlock: 0,
  },
  title: {
    color: $color.foreground,
    flexShrink: 0,
    fontWeight: $fontWeight.medium,
    maxWidth: "100%",
  },
  time: {
    whiteSpace: "nowrap",
  },
  recordedTime: {
    gap: $spacing[0.5],
    display: "flex",
  },
});
