import { RegistryContext, useAtomValue } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import type { Weekday } from "@recount/kernel";
import { use, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent as ReactPointerEvent } from "react";

import { calendarDayCountAtom } from "#atoms/settings.ts";

import type { TimeEntryEditor } from "../../time-entry-editor/use-time-entry-editor.ts";
import { useTimeEntryPreview } from "../../time-entry-editor/use-time-entry-preview.ts";
import type { TimeEntryPreview } from "../../time-entry-interval.ts";
import { calendarSelectionAtom, calendarScaleAtom } from "../calendar-state.ts";
import { getCalendarDays } from "../layout/calendar-time-scale.ts";
import { startCalendarGesture } from "./calendar-gesture.ts";
import type {
  CalendarGesture,
  CalendarGestureCommit,
  CalendarGestureSubject,
} from "./calendar-gesture.ts";
import {
  getCalendarPointerTarget,
  isCalendarBackground,
  readCalendarHit,
} from "./calendar-hit-test.ts";
import type { CalendarPointerTarget } from "./calendar-hit-test.ts";
import type { DragPoint } from "./drag/drag-point.ts";

/** The editor members the calendar uses: it reads the draft and opens, moves, or closes it, never saves. */
type CalendarEditor = Pick<
  TimeEntryEditor,
  | "draftState"
  | "selection"
  | "isWriting"
  | "handleCreateFrom"
  | "handleEdit"
  | "handleIntervalChange"
  | "handleClose"
>;

interface CalendarInteractionProps {
  readonly timeEntries: ReadonlyArray<CompletedTimeEntry>;
  readonly editor: CalendarEditor;
  readonly weekStartsOn: Weekday;
}

/** Binds calendar gestures to React: the gesture module owns policy, this hook owns lifetimes. */
export function useCalendarInteraction({
  timeEntries,
  editor,
  weekStartsOn,
}: CalendarInteractionProps) {
  const registry = use(RegistryContext);
  const draft = useTimeEntryPreview(editor);
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const dayCount = useAtomValue(calendarDayCountAtom);
  const days = getCalendarDays(focusedDay, dayCount, weekStartsOn);
  const root = useRef<HTMLElement>(null);
  const gesture = useRef<CalendarGesture | null>(null);
  const suppressClick = useRef(false);

  const [gesturePreview, setGesturePreview] = useState<TimeEntryPreview | null>(
    null
  );

  // Hit testing reads the per-day scale atoms that rendering subscribes to, at event time.
  function readScales() {
    return days.map((day) => ({
      day,
      scale: registry.get(calendarScaleAtom(day)),
    }));
  }

  function hit(point: DragPoint) {
    return readCalendarHit(root.current, readScales(), point);
  }

  useLayoutEffect(
    () => () => {
      gesture.current?.cancel();
    },
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Navigation cancels the gesture while keeping the form draft.
    [focusedDay, dayCount]
  );

  function commit(next: CalendarGestureCommit) {
    if (next.kind === "create") {
      editor.handleCreateFrom(focusedDay.zone, {
        ...next.interval,
        projectId: null,
        activityId: null,
      });
    } else {
      editor.handleEdit(next.entry, focusedDay.zone, next.interval);
    }
  }

  function resolveSubject(
    target: CalendarPointerTarget
  ): CalendarGestureSubject | null {
    if (target.kind === "empty") {
      return target;
    }

    if (draft?.id === target.entryId) {
      return { kind: "draft", draft, action: target.action };
    }

    const entry = timeEntries.find(({ id }) => id === target.entryId);

    // An unknown card is neither a saved entry nor the open draft.
    return entry == null
      ? null
      : { kind: "entry", entry, action: target.action };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    // Touch and pen keep native scrolling (`touch-action: pan-y`) and the click-to-edit flow.
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      event.pointerType !== "mouse" ||
      editor.isWriting ||
      gesture.current != null
    ) {
      return;
    }

    suppressClick.current = false;
    const target = getCalendarPointerTarget(event.target, event.currentTarget);
    const firstHit = hit(event);
    const scales = readScales();
    const first = scales.at(0);
    const last = scales.at(-1);

    if (target == null || firstHit == null || first == null || last == null) {
      return;
    }

    const subject = resolveSubject(target);

    if (subject == null) {
      return;
    }

    gesture.current = startCalendarGesture({
      root: event.currentTarget,
      press: event.nativeEvent,
      subject,
      firstHit,
      range: { start: first.scale.startUtc, end: last.scale.endUtc },
      hit,
      onActivate: () => {
        suppressClick.current = true;
      },
      onPreview: setGesturePreview,
      onDraftInterval: editor.handleIntervalChange,
      onCommit: commit,
      onEnd: () => {
        gesture.current = null;
      },
    });
  }

  function onClickCapture(event: MouseEvent<HTMLElement>) {
    if (suppressClick.current && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick.current = false;
    }
  }

  // A drag's release click never gets here: the capture handler above stops it.
  function onClick(event: MouseEvent<HTMLElement>) {
    if (
      editor.selection != null &&
      isCalendarBackground(event.target, event.currentTarget)
    ) {
      editor.handleClose();
    }
  }

  // The open draft and a gesture on another entry can be visible at the same time.
  const previews = [draft, gesturePreview].filter(
    (preview): preview is TimeEntryPreview => preview !== null
  );

  return {
    draft,
    previews,
    rootProps: { ref: root, onPointerDown, onClickCapture, onClick },
  };
}
