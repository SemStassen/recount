import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import type { DateTime } from "effect";

import type {
  TimeEntryInterval,
  TimeEntryPreview,
} from "../time-entry-interval.ts";
import { findCalendarScroller } from "./calendar-dom.ts";
import type { CalendarEntryAction } from "./calendar-dom.ts";
import { proposeCalendarInterval } from "./calendar-interaction.ts";
import type {
  CalendarInteractionHit,
  CalendarInteractionIntent,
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

/** What the pointer pressed: empty space, a saved entry, or the editor's open draft. */
export type CalendarGestureSubject =
  | { readonly kind: "empty" }
  | {
      readonly kind: "entry";
      readonly entry: CompletedTimeEntry;
      readonly action: CalendarEntryAction;
    }
  | {
      readonly kind: "draft";
      readonly draft: TimeEntryPreview;
      readonly action: CalendarEntryAction;
    };

export interface CalendarGestureOptions {
  readonly root: HTMLElement;
  readonly press: DragPointerEvent;
  readonly subject: CalendarGestureSubject;
  readonly firstHit: CalendarInteractionHit;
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
  const { subject, firstHit } = options;
  const isDraggingDraft = subject.kind === "draft";
  const source = subject.kind === "entry" ? subject.entry : null;

  const original: TimeEntryInterval =
    subject.kind === "draft"
      ? subject.draft
      : (source ?? { startedAt: firstHit.floor, stoppedAt: firstHit.floor });

  const intent: CalendarInteractionIntent = {
    mode: subject.kind === "empty" ? "create" : subject.action,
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

    // A dragged draft was already edited live, so only the other subjects open the editor.
    if (subject.kind === "empty") {
      options.onCommit({ kind: "create", interval });
    } else if (subject.kind === "entry") {
      options.onCommit({ kind: "edit", entry: subject.entry, interval });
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
        scroller: () => findCalendarScroller(options.root),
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
