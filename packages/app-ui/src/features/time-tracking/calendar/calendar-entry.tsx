import type { TimeEntryId } from "@recount/kernel";
import { HexColor } from "@recount/kernel";
import { textStyles } from "@recount/ui/mixins.stylex";
import {
  $color,
  $fontFamily,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { useCallback, useId, useState } from "react";
import type { KeyboardEventHandler } from "react";

import {
  formatDuration,
  formatUtcOffset,
  formatTimeWithMinutes,
} from "#lib/utils/date-time-format.ts";

import {
  calendarEntryProps,
  calendarItemProps,
  focusAdjacentCalendarItem,
} from "./interaction/calendar-dom.ts";
import { makeCalendarEntrySurface } from "./layout/calendar-entry-surface.ts";
import type { CalendarIntervalLayoutPiece } from "./layout/calendar-interval-layout.ts";

const entryGapPropertyName = "--calendar-entry-gap";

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
  readonly disabled?: boolean;
  readonly onClick?: (() => void) | undefined;
  readonly onKeyDown?: KeyboardEventHandler<HTMLButtonElement> | undefined;
  /** The keys `onKeyDown` handles beside J/K navigation, announced to assistive technology. */
  readonly keyShortcuts?: string | undefined;
}

/** One entry identity and action, even when its visual interval has several pieces. */
export function CalendarEntry({
  variant,
  entryId,
  layoutPieces,
  entry: { startedAt, stoppedAt, project },
  zone,
  disabled,
  onClick,
  onKeyDown,
  keyShortcuts,
}: CalendarEntryProps) {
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
  const startTime = formatTimeWithMinutes(startZoned);
  const endTime = formatTimeWithMinutes(endZoned);
  const projectName = project?.name ?? "Unassigned";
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
      disabled={disabled}
      tabIndex={isPreview ? -1 : undefined}
      {...calendarEntryProps(entryId, "move")}
      {...(isPreview ? {} : calendarItemProps(startedAt.epochMilliseconds))}
      onClick={onClick}
      onKeyDown={(event) => {
        let step: 1 | -1 | null = null;

        if (event.key === "j" || event.key === "ArrowDown") {
          step = 1;
        }

        if (event.key === "k" || event.key === "ArrowUp") {
          step = -1;
        }

        if (step === null) {
          onKeyDown?.(event);
        } else if (focusAdjacentCalendarItem(event.currentTarget, step)) {
          event.preventDefault();
        }
      }}
      aria-keyshortcuts={
        isPreview
          ? undefined
          : ["J K ArrowDown ArrowUp", keyShortcuts].filter(Boolean).join(" ")
      }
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
        isSuggested && styles.suggested,
        surface && styles.surfaceRoot,
        surface && stylex.defaultMarker(),
        isPreview && styles.preview
      )}
    >
      <EntrySurface
        surface={surface}
        isSuggested={isSuggested}
        color={project?.color ?? HexColor.make("#ff0000")}
      />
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

function EntrySurface({
  surface,
  isSuggested,
  color,
}: {
  readonly surface: CalendarEntrySurface | null;
  readonly isSuggested: boolean;
  readonly color: HexColor;
}) {
  const clipId = useId();

  if (!surface) {
    return isSuggested ? null : (
      <span {...stylex.props(styles.handle(color))} />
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

function EntryContent({
  surface,
  isSuggested,
  isSplit,
  hasOffsetTransition,
  duration,
  projectName,
  startTime,
  endTime,
}: {
  readonly surface: CalendarEntrySurface | null;
  readonly isSuggested: boolean;
  readonly isSplit: boolean;
  readonly hasOffsetTransition: boolean;
  readonly duration: string;
  readonly projectName: string;
  readonly startTime: string;
  readonly endTime: string;
}) {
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
      <span
        {...stylex.props(
          styles.title,
          isCompact && styles.titleCompact,
          textStyles.truncate
        )}
      >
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
    borderColor: $color.border,
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: 1,
    overflow: "hidden",
    backgroundColor: { default: $color.card, ":hover": $color.accent },
    color: $color.foreground,
    cursor: "pointer",
    display: "flex",
    opacity: { default: null, ":disabled": 0.6 },
    outlineColor: $color.ring,
    outlineOffset: 2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    position: "absolute",
    textAlign: "start",
    marginRight: "var(--calendar-entry-gap)",
  },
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
    zIndex: 3,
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
      ":focus-visible": 2,
      ":hover": 2,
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
    fill: {
      default: $color.card,
      [stylex.when.ancestor(":hover")]: $color.accent,
    },
    stroke: {
      default: $color.border,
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
  surfaceAccent: (color: HexColor) => ({
    fill: "none",
    stroke: color,
    strokeWidth: 8,
    pointerEvents: "none",
  }),
  handle: (color: HexColor) => ({
    backgroundColor: color,
    flexShrink: 0,
    width: 4,
  }),
  content: {
    padding: $spacing[1],
    gap: $spacing[0.5],
    overflow: "hidden",
    boxSizing: "border-box",
    color: $color.mutedForeground,
    display: "flex",
    flexDirection: "column",
    fontSize: $fontSize.xs,
    minWidth: 0,
  },
  suggestedContent: {
    padding: $spacing[2],
  },
  contentCompact: {
    gap: 0,
    paddingBlock: 0,
  },
  titleCompact: {
    flexShrink: 0,
    fontSize: $fontSize.xs,
    lineHeight: "16px",
  },
  title: {
    color: $color.foreground,
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  time: {
    whiteSpace: "nowrap",
  },
  recordedTime: {
    gap: $spacing[1],
    display: "flex",
    fontFamily: $fontFamily.monospace,
  },
});
