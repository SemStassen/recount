import { trackPointer } from "./pointer-session.ts";
import type { DragPointerEvent } from "./pointer-session.ts";

export type DragCancellation = "escape" | "blur" | "pointer";

interface PointerDragOptions {
  readonly target: EventTarget;
  readonly capture: Pick<
    HTMLElement,
    "setPointerCapture" | "hasPointerCapture" | "releasePointerCapture"
  >;
  readonly press: DragPointerEvent;
  readonly onStart: (event: DragPointerEvent) => void;
  readonly onMove: (event: DragPointerEvent) => void;
  readonly onRelease: (event: DragPointerEvent, isActive: boolean) => void;
  readonly onCancel: (reason: DragCancellation) => void;
}

/** One press-to-release lifetime, including threshold, quick releases, and cancellation. */
export function startPointerDrag(options: PointerDragOptions) {
  const { target, capture, press } = options;
  let isTracking = true;
  let isActive = false;

  function releaseCapture() {
    if (capture.hasPointerCapture(press.pointerId)) {
      capture.releasePointerCapture(press.pointerId);
    }
  }

  function stop() {
    if (!isTracking) {
      return;
    }

    isTracking = false;
    stopTracking();
    target.removeEventListener("keydown", onKeyDown);
    target.removeEventListener("blur", onBlur);
    releaseCapture();
  }

  function activate(event: DragPointerEvent) {
    if (
      isActive ||
      Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) <
        5
    ) {
      return;
    }

    isActive = true;
    options.onStart(event);
  }

  function cancel(reason: DragCancellation) {
    if (!isTracking) {
      return;
    }

    stop();
    options.onCancel(reason);
  }

  function onKeyDown(event: Event) {
    if (event instanceof KeyboardEvent && event.key === "Escape") {
      event.preventDefault();
      cancel("escape");
    }
  }

  function onBlur() {
    cancel("blur");
  }

  const stopTracking = trackPointer(target, press.pointerId, {
    move(event) {
      const wasActive = isActive;
      activate(event);

      if (!isTracking || !isActive) {
        return;
      }

      if (!wasActive) {
        // Capture is a routing optimization; window tracking remains the owner.
        try {
          capture.setPointerCapture(event.pointerId);
        } catch {
          /* A rapidly released pointer may already be inactive. */
        }
      }

      event.preventDefault();
      options.onMove(event);
    },
    release(event) {
      activate(event);
      stop();
      options.onRelease(event, isActive);
    },
    cancel: () => {
      cancel("pointer");
    },
  });

  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("blur", onBlur);

  return { stop };
}
