import { RegistryContext, useAtomValue } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { use, useLayoutEffect, useRef } from "react";
import type { MouseEvent, PointerEvent as ReactPointerEvent } from "react";

import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import {
  getCalendarPointerTarget,
  readCalendarHit,
} from "./calendar-hit-test.ts";
import { startCalendarPointerSession } from "./calendar-pointer-session.ts";
import type { CalendarPointerSession } from "./calendar-pointer-session.ts";
import { calendarSelectionAtom, calendarScaleAtom } from "./calendar-state.ts";
import { getCalendarDays } from "./calendar-time-scale.ts";

export interface CalendarEditorProps {
  readonly editor: TimeEntryEditor;
}

interface CalendarInteractionProps extends CalendarEditorProps {
  readonly timeEntries: ReadonlyArray<CompletedTimeEntry>;
}

/** DOM measurements and eager native acquisition; the actor owns editing policy and resource scopes. */
export function useCalendarInteraction({
  timeEntries,
  editor,
}: CalendarInteractionProps) {
  const registry = use(RegistryContext);
  const { focusedDay, view } = useAtomValue(calendarSelectionAtom);
  const days = getCalendarDays(focusedDay, view);
  const root = useRef<HTMLElement>(null);
  const session = useRef<CalendarPointerSession | null>(null);
  const suppressClick = useRef(false);

  const scales = days.map((day) => ({
    day,
    scale: registry.get(calendarScaleAtom(day)),
  }));

  useLayoutEffect(
    () => () => {
      session.current?.cancel();
    },
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Navigation ends the native gesture while preserving the editor draft.
    [focusedDay, view]
  );
  useLayoutEffect(
    () => () => {
      session.current?.stop();
    },
    []
  );

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      event.pointerType === "touch" ||
      !editor.isReady ||
      !editor.canGesture
    ) {
      return;
    }

    suppressClick.current = false;
    const target = getCalendarPointerTarget(event.target, event.currentTarget);

    const hit = (point: {
      readonly clientX: number;
      readonly clientY: number;
    }) => readCalendarHit(root.current, scales, point);

    const initialHit = hit(event);
    const first = scales.at(0);
    const last = scales.at(-1);

    if (!target || !initialHit || !first || !last) {
      return;
    }

    const source =
      timeEntries.find((entry) => entry.id === target.entryId) ?? null;

    if (
      target.entryId !== undefined &&
      !source &&
      editor.selection?.id !== target.entryId
    ) {
      return;
    }

    session.current?.cancel();

    const pointer = startCalendarPointerSession({
      root: event.currentTarget,
      press: event.nativeEvent,
      hit,
      onActivate() {
        suppressClick.current = true;
      },
    });

    session.current = pointer;
    editor.handleGesturePress({
      session: pointer,
      entryId: target.entryId ?? null,
      entry: source,
      draftId: TimeEntryId.make(generateUUID()),
      zone: focusedDay.zone,
      hit: initialHit,
      mode: target.mode,
      rangeStart: first.scale.startUtc,
      rangeEnd: last.scale.endUtc,
    });
  }

  function onClickCapture(event: MouseEvent<HTMLElement>) {
    if (suppressClick.current && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick.current = false;
    }
  }

  return { rootProps: { ref: root, onPointerDown, onClickCapture } };
}
