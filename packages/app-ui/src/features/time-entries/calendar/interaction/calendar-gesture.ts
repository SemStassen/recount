import type { TimeEntry } from "@recount/domain/time-entry";
import { generateUuid, TimeEntryId } from "@recount/kernel";
import type { Period } from "@recount/kernel";

import type { TimeEntryPreview } from "../../time-entry-preview.ts";
import { findCalendarScroller } from "./calendar-dom.ts";
import type { CalendarEntryAction } from "./calendar-dom.ts";
import { proposeCalendarPeriod } from "./calendar-period-proposal.ts";
import type {
  CalendarHit,
  CalendarProposalIntent,
} from "./calendar-period-proposal.ts";
import { startDragAutoscroll } from "./drag/autoscroll.ts";
import type { DragPoint } from "./drag/drag-point.ts";
import { startPointerDrag } from "./drag/pointer-drag.ts";
import type { DragPointerEvent } from "./drag/pointer-drag.ts";

/** What a released gesture asks the editor to open. Releasing never saves. */
export type CalendarGestureCommit =
  | {
      readonly kind: "create";
      readonly period: Period;
    }
  | {
      readonly kind: "edit";
      readonly entry: TimeEntry;
      readonly period: Period;
    };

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

export interface CalendarGestureOptions {
  readonly root: HTMLElement;
  readonly press: DragPointerEvent;
  readonly subject: CalendarGestureSubject;
  readonly firstHit: CalendarHit;
  readonly range: Period;
  readonly hit: (point: DragPoint) => CalendarHit | null;
  /** Called once the pointer passes the drag threshold. */
  readonly onActivate: () => void;
  readonly onPreview: (preview: TimeEntryPreview | null) => void;
  /** Writes times into the open draft while that draft itself is dragged. */
  readonly onDraftPeriod: (period: Period) => void;
  readonly onCommit: (commit: CalendarGestureCommit) => void;
  /** Called exactly once, after a release or a cancellation. */
  readonly onEnd: () => void;
}

/**
 * Runs one calendar gesture: its proposals, its preview, and what happens on release or cancel.
 *
 * A drag of the open draft edits the draft live. A cancel restores its times from before the drag.
 * All other gestures only show a preview, so a cancel changes nothing. A release opens the
 * editor with the proposed period.
 */
export function startCalendarGesture(options: CalendarGestureOptions) {
  const { subject, firstHit } = options;
  const isDraggingDraft = subject.kind === "draft";
  const source = subject.kind === "entry" ? subject.entry : null;

  const original: Period =
    subject.kind === "draft"
      ? subject.draft.period
      : (source?.period ?? { start: firstHit.floor, end: firstHit.floor });

  const intent: CalendarProposalIntent = {
    mode: subject.kind === "empty" ? "create" : subject.action,
    original,
    anchor: firstHit.instant,
    rangeStart: options.range.start,
    rangeEnd: options.range.end,
  };

  const previewId = source?.id ?? TimeEntryId.make(generateUuid());

  let point: DragPoint = options.press;
  let lastProposal: Period | null = null;
  let isActive = false;
  let isEnded = false;
  let autoscroll: ReturnType<typeof startDragAutoscroll> | null = null;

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

  function propose(hit: CalendarHit) {
    const period = proposeCalendarPeriod(intent, hit);

    if (lastProposal && isSamePeriod(lastProposal, period)) {
      return period;
    }

    lastProposal = period;

    if (isDraggingDraft) {
      options.onDraftPeriod(period);
    } else {
      options.onPreview({
        id: previewId,
        period,
        projectId: source?.projectId ?? null,
      });
    }

    return period;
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
      options.onDraftPeriod(original);
    }

    end();
  }

  function release(event: DragPointerEvent, isDragActive: boolean) {
    const hit = options.hit(event);

    if (!isDragActive || !hit) {
      cancel();

      return;
    }

    const period = propose(hit);
    end();

    // A dragged draft was already edited live, so only the other subjects open the editor.
    if (subject.kind === "empty") {
      options.onCommit({ kind: "create", period });
    } else if (subject.kind === "entry") {
      options.onCommit({ kind: "edit", entry: subject.entry, period });
    }
  }

  return { cancel };
}

export type CalendarGesture = ReturnType<typeof startCalendarGesture>;

function isSamePeriod(a: Period, b: Period) {
  return (
    a.start.epochMilliseconds === b.start.epochMilliseconds &&
    a.end.epochMilliseconds === b.end.epochMilliseconds
  );
}
