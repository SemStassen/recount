import { generateUUID } from "@recount/kernel";
import { Effect, Queue, Stream } from "effect";
import type { Cause } from "effect";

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
  readonly events: Stream.Stream<CalendarPointerMessage>;
  readonly autoscroll: Effect.Effect<never>;
  readonly cancel: () => void;
  readonly stop: () => void;
}

/** Attach immediately so rapid releases are buffered before the actor starts consuming. */
export function startCalendarPointerSession(options: {
  readonly root: HTMLElement;
  readonly press: DragPointerEvent;
  readonly hit: (point: DragPoint) => CalendarInteractionHit | null;
  readonly onActivate: () => void;
}): CalendarPointerSession {
  const id = generateUUID();

  const queue = Effect.runSync(
    Queue.unbounded<CalendarPointerMessage, Cause.Done>()
  );

  let point = options.press;
  let startedAt = options.press.timeStamp;
  let isFinished = false;
  let isStopped = false;
  let scroll: ReturnType<typeof startDragAutoscroll> | null = null;

  function offer(message: CalendarPointerMessage) {
    Queue.offerUnsafe(queue, message);
  }

  const pointer = startPointerDrag({
    target: window,
    capture: options.root,
    press: options.press,
    onStart(event) {
      point = event;
      startedAt = event.timeStamp;
      options.onActivate();
      offer({ type: "dragStarted", gestureId: id });
    },
    onMove(event) {
      point = event;
      const hit = options.hit(event);

      if (hit) {
        offer({ type: "pointerMoved", gestureId: id, hit });
      }
    },
    onRelease(event, isActive) {
      isFinished = true;
      scroll?.stop();
      offer({
        type: "pointerReleased",
        gestureId: id,
        hit: options.hit(event),
        isActive,
      });
    },
    onCancel: cancel,
  });

  function cancel() {
    if (isFinished) {
      return;
    }

    isFinished = true;
    pointer.stop();
    scroll?.stop();
    offer({ type: "gestureCancelled", gestureId: id });
  }

  function stop() {
    if (isStopped) {
      return;
    }

    isStopped = true;
    isFinished = true;
    pointer.stop();
    scroll?.stop();
    Queue.endUnsafe(queue);
  }

  const autoscroll = Effect.gen(function* () {
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        if (isFinished) {
          return null;
        }

        scroll = startDragAutoscroll({
          startedAt,
          scroller: () =>
            options.root.querySelector<HTMLElement>("[data-calendar-scroll]"),
          point: () => point,
          canScroll: (position) => options.hit(position) !== null,
          onFrame(position) {
            const hit = options.hit(position);

            if (hit) {
              offer({ type: "pointerMoved", gestureId: id, hit });
            }
          },
        });

        return scroll;
      }),
      (resource) => Effect.sync(() => resource?.stop())
    );

    return yield* Effect.never;
  });

  return {
    id,
    events: Stream.unwrap(
      Effect.gen(function* () {
        yield* Effect.acquireRelease(Effect.void, () => Effect.sync(stop));

        return Stream.fromQueue(queue);
      })
    ),
    autoscroll: Effect.scoped(autoscroll),
    cancel,
    stop,
  };
}
