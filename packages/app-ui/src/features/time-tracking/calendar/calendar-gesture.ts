import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import type { DateTime } from "effect";

import type {
  TimeEntryInterval,
  TimeEntryPreview,
} from "../time-entry-editor/use-time-entry-editor.ts";
import { proposeCalendarInterval } from "./calendar-interaction.ts";
import type {
  CalendarInteractionHit,
  CalendarInteractionMode,
} from "./calendar-interaction.ts";
import { startDragAutoscroll } from "./drag/autoscroll.ts";
import type { DragPoint } from "./drag/drag-point.ts";
import { startPointerDrag } from "./drag/pointer-drag.ts";
import type { DragPointerEvent } from "./drag/pointer-drag.ts";

/** What a released gesture asks the editor to open. Releasing never saves. */
export type CalendarGestureCommit =
  | {
      readonly kind: "create";
      readonly interval: TimeEntryInterval;
    }
  | {
      readonly kind: "edit";
      readonly entry: CompletedTimeEntry;
      readonly interval: TimeEntryInterval;
    };

export interface CalendarGestureOptions {
  readonly root: HTMLElement;
  readonly press: DragPointerEvent;
  readonly mode: CalendarInteractionMode;
  readonly firstHit: CalendarInteractionHit;
  /** The entry card under the pointer; undefined for empty space. */
  readonly entryId: string | undefined;
  /** The saved entry under the pointer, or null for empty space or an unsaved draft. */
  readonly source: CompletedTimeEntry | null;
  /** The editor's open draft, if any. */
  readonly draft: TimeEntryPreview | null;
  readonly range: {
    readonly start: DateTime.Utc;
    readonly end: DateTime.Utc;
  };
  readonly hit: (point: DragPoint) => CalendarInteractionHit | null;
  /** Called once the pointer passes the drag threshold. */
  readonly onActivate: () => void;
  /** Shows or clears a temporary preview that lives only for this gesture. */
  readonly onPreview: (preview: TimeEntryPreview | null) => void;
  /** Writes times into the open draft while that draft itself is dragged. */
  readonly onDraftInterval: (interval: TimeEntryInterval) => void;
  readonly onCommit: (commit: CalendarGestureCommit) => void;
  /** Called exactly once, after a release or a cancellation. */
  readonly onEnd: () => void;
}

/**
 * Owns one calendar gesture: its proposals, preview, and release or cancellation policy.
 *
 * Dragging the open draft edits it live and restores its pre-drag times on cancellation.
 * Every other gesture only previews, so a cancelled gesture changes nothing; its release
 * opens the editor with the proposed interval.
 */
export function startCalendarGesture(options: CalendarGestureOptions) {
  const { draft, source, mode, firstHit } = options;

  const isDraggingDraft =
    draft !== null && mode !== "create" && options.entryId === draft.id;

  const original: TimeEntryInterval = isDraggingDraft
    ? draft
    : (source ?? { startedAt: firstHit.floor, stoppedAt: firstHit.floor });

  const intent = {
    mode,
    original,
    anchor: firstHit.instant,
    rangeStart: options.range.start,
    rangeEnd: options.range.end,
  };

  const previewId = source?.id ?? TimeEntryId.make(generateUUID());

  let point: DragPoint = options.press;
  let lastProposal: TimeEntryInterval | null = null;
  let isActive = false;
  let isEnded = false;
  let autoscroll: ReturnType<typeof startDragAutoscroll> | null = null;

  function propose(hit: CalendarInteractionHit) {
    const interval = proposeCalendarInterval(intent, hit);

    if (lastProposal && isSameInterval(lastProposal, interval)) {
      return interval;
    }

    lastProposal = interval;

    if (isDraggingDraft) {
      options.onDraftInterval(interval);
    } else {
      options.onPreview({
        ...interval,
        id: previewId,
        projectId: source?.projectId ?? null,
      });
    }

    return interval;
  }

  function proposeAt(next: DragPoint) {
    point = next;
    const hit = options.hit(next);

    if (hit) {
      propose(hit);
    }
  }

  function end() {
    if (isEnded) {
      return;
    }

    isEnded = true;
    pointer.stop();
    autoscroll?.stop();

    if (!isDraggingDraft) {
      options.onPreview(null);
    }

    options.onEnd();
  }

  function cancel() {
    if (isEnded) {
      return;
    }

    if (isActive && isDraggingDraft) {
      options.onDraftInterval(original);
    }

    end();
  }

  function release(event: DragPointerEvent, isDragActive: boolean) {
    const hit = options.hit(event);

    if (!isDragActive || !hit) {
      cancel();

      return;
    }

    const interval = propose(hit);
    end();

    if (isDraggingDraft) {
      return;
    }

    if (mode === "create") {
      options.onCommit({ kind: "create", interval });
    } else if (source) {
      options.onCommit({ kind: "edit", entry: source, interval });
    }
  }

  const pointer = startPointerDrag({
    target: window,
    capture: options.root,
    press: options.press,
    onStart(event) {
      isActive = true;
      point = event;
      options.onActivate();

      autoscroll = startDragAutoscroll({
        startedAt: event.timeStamp,
        scroller: () =>
          options.root.querySelector<HTMLElement>("[data-calendar-scroll]"),
        point: () => point,
        canScroll: (position) => options.hit(position) !== null,
        onFrame: proposeAt,
      });
    },
    onMove: proposeAt,
    onRelease: release,
    onCancel: cancel,
  });

  return { cancel };
}

export type CalendarGesture = ReturnType<typeof startCalendarGesture>;

function isSameInterval(a: TimeEntryInterval, b: TimeEntryInterval) {
  return (
    a.startedAt.epochMilliseconds === b.startedAt.epochMilliseconds &&
    a.stoppedAt.epochMilliseconds === b.stoppedAt.epochMilliseconds
  );
}
