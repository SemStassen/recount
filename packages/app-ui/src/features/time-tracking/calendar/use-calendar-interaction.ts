import { RegistryContext, useAtomValue } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { DateTime } from "effect";
import { use, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent as ReactPointerEvent } from "react";

import type {
  TimeEntryEditor,
  TimeEntryPreview,
} from "../time-entry-editor/use-time-entry-editor.ts";
import {
  getCalendarPointerTarget,
  readCalendarHit,
} from "./calendar-hit-test.ts";
import { proposeCalendarInterval } from "./calendar-interaction.ts";
import type { CalendarInteractionHit } from "./calendar-interaction.ts";
import { calendarSelectionAtom, calendarScaleAtom } from "./calendar-state.ts";
import { getCalendarDays } from "./calendar-time-scale.ts";
import { startDragAutoscroll } from "./drag/autoscroll.ts";
import { startPointerDrag } from "./drag/pointer-drag.ts";
import type { DragPointerEvent } from "./drag/pointer-drag.ts";

export interface CalendarEditorProps {
  readonly preview: TimeEntryPreview | null;
  readonly onCreate: TimeEntryEditor["handleCreate"];
  readonly onEdit: TimeEntryEditor["handleEdit"];
  readonly onIntervalChange: TimeEntryEditor["handleIntervalChange"];
}

interface CalendarInteractionProps extends CalendarEditorProps {
  readonly timeEntries: ReadonlyArray<CompletedTimeEntry>;
}

/** Pointer proposals edit the form directly; only a closed panel needs a temporary preview. */
export function useCalendarInteraction({
  timeEntries,
  preview,
  onCreate,
  onEdit,
  onIntervalChange,
}: CalendarInteractionProps) {
  const registry = use(RegistryContext);
  const { focusedDay, view } = useAtomValue(calendarSelectionAtom);
  const days = getCalendarDays(focusedDay, view);
  const root = useRef<HTMLElement>(null);
  const pointer = useRef<ReturnType<typeof startPointerDrag> | null>(null);
  const scroll = useRef<ReturnType<typeof startDragAutoscroll> | null>(null);
  const point = useRef<DragPointerEvent | null>(null);
  const cancelDrag = useRef<(() => void) | null>(null);
  const suppressClick = useRef(false);

  const [pointerPreview, setPointerPreview] = useState<TimeEntryPreview | null>(
    null
  );

  const [creationId, setCreationId] = useState<TimeEntryId | null>(null);

  // Rendering and hit testing use the same per-day scale atoms.
  const scales = days.map((day) => ({
    day,
    scale: registry.get(calendarScaleAtom(day)),
  }));

  function hit(next: { readonly clientX: number; readonly clientY: number }) {
    return readCalendarHit(root.current, scales, next);
  }

  function stop() {
    pointer.current?.stop();
    scroll.current?.stop();
    pointer.current = null;
    scroll.current = null;
  }

  useLayoutEffect(
    () => () => {
      cancelDrag.current?.();
    },
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Navigation cancels the gesture while keeping the form draft.
    [focusedDay, view]
  );

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      event.pointerType === "touch"
    ) {
      return;
    }

    suppressClick.current = false;
    const target = getCalendarPointerTarget(event.target, event.currentTarget);
    const initialHit = hit(event);

    if (!target || !initialHit) {
      return;
    }

    const source =
      timeEntries.find((entry) => entry.id === target.entryId) ?? null;

    const isEditing = preview !== null && preview.id === target.entryId;

    if (target.entryId !== undefined && !source && !isEditing) {
      return;
    }

    const original = isEditing
      ? preview
      : (source ?? {
          startedAt: initialHit.floor,
          stoppedAt: initialHit.floor,
        });

    const first = scales.at(0);
    const last = scales.at(-1);

    if (!first || !last) {
      return;
    }

    const intent = {
      mode: target.mode,
      original,
      anchor: initialHit.instant,
      rangeStart: first.scale.startUtc,
      rangeEnd: last.scale.endUtc,
    };

    const id = isEditing
      ? preview.id
      : (source?.id ?? TimeEntryId.make(generateUUID()));

    const hasEditor = preview !== null;
    let isActive = false;

    function openEntry() {
      if (!isEditing && source) {
        onEdit(source, focusedDay.zone);
      }
    }

    function propose(next: CalendarInteractionHit) {
      const interval = proposeCalendarInterval(intent, next);

      if (hasEditor) {
        onIntervalChange(interval);
      } else {
        setPointerPreview({
          ...interval,
          id,
          projectId: source?.projectId ?? null,
        });
      }

      return interval;
    }

    function cancel() {
      stop();

      if (isActive && preview) {
        onIntervalChange(target?.mode === "create" ? preview : original);
      }

      setCreationId(null);
      setPointerPreview(null);
      cancelDrag.current = null;
    }

    function move(next: DragPointerEvent) {
      point.current = next;
      const nextHit = hit(next);

      if (nextHit) {
        propose(nextHit);
      }
    }

    cancelDrag.current = cancel;
    point.current = event.nativeEvent;
    pointer.current = startPointerDrag({
      target: window,
      capture: event.currentTarget,
      press: event.nativeEvent,
      onStart(next) {
        isActive = true;
        suppressClick.current = true;

        if (hasEditor) {
          if (target.mode === "create") {
            setCreationId(id);
          } else {
            openEntry();
          }
        }

        point.current = next;
        scroll.current = startDragAutoscroll({
          startedAt: next.timeStamp,
          scroller: () =>
            root.current?.querySelector<HTMLElement>(
              "[data-calendar-scroll]"
            ) ?? null,
          point: () => point.current ?? next,
          canScroll: (position) => hit(position) !== null,
          onFrame: (position) => {
            const nextHit = hit(position);

            if (nextHit) {
              propose(nextHit);
            }
          },
        });
      },
      onMove: move,
      onRelease(next, active) {
        const nextHit = hit(next);

        if (!active || !nextHit) {
          cancel();

          return;
        }

        const interval = propose(nextHit);
        stop();

        if (target.mode === "create") {
          onCreate(DateTime.setZone(interval.startedAt, focusedDay.zone), {
            startedAt: interval.startedAt.epochMilliseconds,
            stoppedAt: interval.stoppedAt.epochMilliseconds,
            projectId: null,
            activityId: null,
          });
        } else if (!hasEditor) {
          openEntry();
          onIntervalChange(interval);
        }

        setCreationId(null);
        setPointerPreview(null);
        cancelDrag.current = null;
      },
      onCancel: cancel,
    });
  }

  function onClickCapture(event: MouseEvent<HTMLElement>) {
    if (suppressClick.current && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick.current = false;
    }
  }

  return {
    preview:
      creationId && preview
        ? { ...preview, id: creationId, projectId: null }
        : pointerPreview,
    rootProps: { ref: root, onPointerDown, onClickCapture },
  };
}
