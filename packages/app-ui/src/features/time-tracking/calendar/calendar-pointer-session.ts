import { generateUUID } from "@recount/kernel";

import type { CalendarInteractionHit } from "./calendar-interaction.ts";
import { startDragAutoscroll } from "./drag/autoscroll.ts";
import type { DragPoint } from "./drag/autoscroll.ts";
import { startPointerDrag } from "./drag/pointer-drag.ts";
import type { DragPointerEvent } from "./drag/pointer-drag.ts";

export type CalendarPointerMessage =
  | { readonly type: "dragStarted"; readonly gestureId: string }
  | {
      readonly type: "pointerMoved";
      readonly gestureId: string;
      readonly hit: CalendarInteractionHit;
    }
  | {
      readonly type: "pointerReleased";
      readonly gestureId: string;
      readonly hit: CalendarInteractionHit | null;
      readonly isActive: boolean;
    }
  | { readonly type: "gestureCancelled"; readonly gestureId: string };

export interface CalendarPointerSession {
  readonly id: string;
  readonly subscribe: (
    send: (message: CalendarPointerMessage) => void,
    onEnd: () => void
  ) => () => void;
  readonly startAutoscroll: () => () => void;
  readonly cancel: () => void;
  readonly stop: () => void;
}

/** The callback actor acquires listeners synchronously, before the press handler returns. */
export function createCalendarPointerSession(options: {
  readonly root: HTMLElement;
  readonly press: DragPointerEvent;
  readonly hit: (point: DragPoint) => CalendarInteractionHit | null;
  readonly onActivate: () => void;
}): CalendarPointerSession {
  const id = generateUUID();
  let send: ((message: CalendarPointerMessage) => void) | null = null;
  let onEnd: (() => void) | null = null;
  let point = options.press;
  let startedAt = options.press.timeStamp;
  let isFinished = false;
  let isStopped = false;
  let pointer: ReturnType<typeof startPointerDrag> | null = null;
  let scroll: ReturnType<typeof startDragAutoscroll> | null = null;

  function cancel() {
    if (isFinished) {
      return;
    }

    isFinished = true;
    pointer?.stop();
    scroll?.stop();
    send?.({ type: "gestureCancelled", gestureId: id });
  }

  function stop() {
    if (isStopped) {
      return;
    }

    isStopped = true;
    isFinished = true;
    pointer?.stop();
    scroll?.stop();
    send = null;
    const complete = onEnd;
    onEnd = null;
    complete?.();
  }

  return {
    id,
    subscribe(listener, complete) {
      if (isStopped) {
        complete();

        return stop;
      }

      send = listener;
      onEnd = complete;
      pointer = startPointerDrag({
        target: window,
        capture: options.root,
        press: options.press,
        onStart(event) {
          point = event;
          startedAt = event.timeStamp;
          options.onActivate();
          listener({ type: "dragStarted", gestureId: id });
        },
        onMove(event) {
          point = event;
          const hit = options.hit(event);

          if (hit) {
            listener({ type: "pointerMoved", gestureId: id, hit });
          }
        },
        onRelease(event, isActive) {
          isFinished = true;
          scroll?.stop();
          listener({
            type: "pointerReleased",
            gestureId: id,
            hit: options.hit(event),
            isActive,
          });
        },
        onCancel: cancel,
      });

      return stop;
    },
    startAutoscroll() {
      if (!isFinished) {
        scroll = startDragAutoscroll({
          startedAt,
          scroller: () =>
            options.root.querySelector<HTMLElement>("[data-calendar-scroll]"),
          point: () => point,
          canScroll: (position) => options.hit(position) !== null,
          onFrame(position) {
            const hit = options.hit(position);

            if (hit) {
              send?.({ type: "pointerMoved", gestureId: id, hit });
            }
          },
        });
      }

      return () => scroll?.stop();
    },
    cancel,
    stop,
  };
}
