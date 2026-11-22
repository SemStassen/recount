import type { TimeEntry } from "@recount/domain/time-entry";
import type { TimeRange } from "@recount/kernel";
import { generateUuid, TimeEntryId } from "@recount/kernel";
import { DateTime } from "effect";

import type { TimeEntryPreview } from "../../time-entry-editor/use-time-entry-preview.ts";
import { findCalendarScroller } from "./calendar-dom.ts";
import type { CalendarEntryAction } from "./calendar-dom.ts";
import { proposeCalendarInterval } from "./calendar-interval-proposal.ts";
import type {
  CalendarHit,
  CalendarProposalIntent,
} from "./calendar-interval-proposal.ts";
import { startDragAutoscroll } from "./drag/drag-autoscroll.ts";
import type { DragAutoscroll } from "./drag/drag-autoscroll.ts";
import type { DragPoint } from "./drag/drag-point.ts";
import { startPointerDrag } from "./drag/start-pointer-drag.ts";
import type { DragPointerEvent } from "./drag/start-pointer-drag.ts";

export type CalendarGestureSubject =
  | { readonly kind: "empty" }
  | {
      readonly kind: "entry";
      readonly entry: TimeEntry;
      readonly action: CalendarEntryAction;
    }
  | {
      readonly kind: "draft";
      readonly draft: TimeEntryPreview;
      readonly action: CalendarEntryAction;
    };

/** What a released gesture asks the editor to open. Releasing never saves. */
export type CalendarGestureCommit =
  | {
      readonly kind: "create";
      readonly interval: TimeRange;
    }
  | {
      readonly kind: "edit";
      readonly entry: TimeEntry;
      readonly interval: TimeRange;
    };

export interface CalendarGestureOptions {
  readonly root: HTMLElement;
  readonly press: DragPointerEvent;
  readonly subject: CalendarGestureSubject;
  readonly firstHit: CalendarHit;
  readonly range: TimeRange;
  readonly hit: (point: DragPoint) => CalendarHit | null;
  /** Called once the pointer passes the drag threshold. */
  readonly onActivate: () => void;
  readonly onPreview: (preview: TimeEntryPreview | null) => void;
  /** Writes times into the open draft while that draft itself is dragged. */
  readonly onDraftInterval: (interval: TimeRange) => void;
  readonly onCommit: (commit: CalendarGestureCommit) => void;
  /** Called exactly once, after a release or a cancellation. */
  readonly onEnd: () => void;
}

function isSameInterval(a: TimeRange, b: TimeRange) {
  return (
    DateTime.Equivalence(a.start, b.start) && DateTime.Equivalence(a.end, b.end)
  );
}

/**
 * Runs one calendar gesture: its proposals, its preview, and what happens on release or cancel.
 *
 * A drag of the open draft edits the draft live. A cancel restores its times from before the drag.
 * All other gestures only show a preview, so a cancel changes nothing. A release opens the
 * editor with the proposed interval.
 */
export function startCalendarGesture(options: CalendarGestureOptions) {
  const { subject, firstHit } = options;
  const isDraggingDraft = subject.kind === "draft";
  const source = subject.kind === "entry" ? subject.entry : null;

  const original: TimeRange =
    subject.kind === "draft"
      ? subject.draft.interval
      : (source?.interval ?? {
          start: firstHit.floor,
          end: firstHit.floor,
        });

  const intent: CalendarProposalIntent = {
    mode: subject.kind === "empty" ? "create" : subject.action,
    original,
    anchor: firstHit.instant,
    range: options.range,
  };

  const previewId = source?.id ?? TimeEntryId.make(generateUuid());

  let point: DragPoint = options.press;
  let lastProposal: TimeRange | null = null;
  let isActive = false;
  let isEnded = false;
  let autoscroll: DragAutoscroll | null = null;
  const ended = new AbortController();

  function propose(hit: CalendarHit) {
    const interval = proposeCalendarInterval(intent, hit);

    if (lastProposal && isSameInterval(lastProposal, interval)) {
      return interval;
    }

    lastProposal = interval;

    if (isDraggingDraft) {
      options.onDraftInterval(interval);
    } else {
      options.onPreview({
        interval,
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
    ended.abort();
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

  startPointerDrag({
    target: window,
    capture: options.root,
    press: options.press,
    signal: ended.signal,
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
