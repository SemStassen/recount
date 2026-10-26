import type { DragPoint } from "./drag-point.ts";

export interface DragPointerEvent extends Event, DragPoint {
  readonly pointerId: number;
  readonly buttons: number;
}

/** Movement before a press becomes a drag, so a click stays a click. */
const DRAG_THRESHOLD_PIXELS = 5;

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
  readonly onCancel: () => void;
}

/** Runs one pointer's window-level lifetime: threshold, capture and cancellation. */
export function startPointerDrag(options: PointerDragOptions) {
  const { target, capture, press } = options;
  const listenerOptions = { capture: true, passive: false };
  let isTracking = true;
  let isActive = false;

  function stop() {
    if (!isTracking) {
      return;
    }

    isTracking = false;
    target.removeEventListener("pointermove", onMove, listenerOptions);
    target.removeEventListener("pointerup", onRelease, listenerOptions);
    target.removeEventListener("pointercancel", onCancel, listenerOptions);
    target.removeEventListener("keydown", onKeyDown);
    target.removeEventListener("blur", cancel);

    if (capture.hasPointerCapture(press.pointerId)) {
      capture.releasePointerCapture(press.pointerId);
    }
  }

  function ownsPointer(event: Event): event is DragPointerEvent {
    return (
      isTracking &&
      event instanceof PointerEvent &&
      event.pointerId === press.pointerId
    );
  }

  function activate(event: DragPointerEvent) {
    if (
      isActive ||
      Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) <
        DRAG_THRESHOLD_PIXELS
    ) {
      return;
    }

    isActive = true;
    options.onStart(event);
  }

  function cancel() {
    if (!isTracking) {
      return;
    }

    stop();
    options.onCancel();
  }

  function onKeyDown(event: Event) {
    if (event instanceof KeyboardEvent && event.key === "Escape") {
      event.preventDefault();
      cancel();
    }
  }

  function onMove(event: Event) {
    if (!ownsPointer(event)) {
      return;
    }

    // `buttons` is a bitmask. If the primary button is not down, a release was missed.
    if (event.buttons % 2 === 0) {
      onRelease(event);

      return;
    }

    const wasActive = isActive;
    activate(event);

    if (!isTracking || !isActive) {
      return;
    }

    if (!wasActive) {
      // Capture only optimizes event routing. Window tracking stays the owner.
      try {
        capture.setPointerCapture(event.pointerId);
      } catch {
        /* A rapidly released pointer may already be inactive. */
      }
    }

    event.preventDefault();
    options.onMove(event);
  }

  function onRelease(event: Event) {
    if (!ownsPointer(event)) {
      return;
    }

    activate(event);
    stop();
    options.onRelease(event, isActive);
  }

  function onCancel(event: Event) {
    if (ownsPointer(event)) {
      cancel();
    }
  }

  target.addEventListener("pointermove", onMove, listenerOptions);
  target.addEventListener("pointerup", onRelease, listenerOptions);
  target.addEventListener("pointercancel", onCancel, listenerOptions);
  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("blur", cancel);

  return { stop };
}
