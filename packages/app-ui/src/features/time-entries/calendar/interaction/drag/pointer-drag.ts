import type { DragPoint } from "./drag-point.ts";

/** Movement before a press becomes a drag, so a click stays a click. */
const dragThresholdPixels = 5;

export interface DragPointerEvent extends Event, DragPoint {
  readonly pointerId: number;
  readonly buttons: number;
}

interface PointerDragOptions {
  readonly target: EventTarget;
  readonly capture: Pick<
    HTMLElement,
    "setPointerCapture" | "hasPointerCapture" | "releasePointerCapture"
  >;
  readonly press: DragPointerEvent;
  /** Aborting it stops the drag without calling `onCancel`. */
  readonly signal: AbortSignal;
  readonly onStart: (event: DragPointerEvent) => void;
  readonly onMove: (event: DragPointerEvent) => void;
  readonly onRelease: (event: DragPointerEvent, isActive: boolean) => void;
  readonly onCancel: () => void;
}

export function startPointerDrag(options: PointerDragOptions) {
  const { target, capture, press } = options;
  const listeners = new AbortController();
  let isTracking = true;
  let isActive = false;

  function stop() {
    if (!isTracking) {
      return;
    }

    isTracking = false;
    listeners.abort();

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
        dragThresholdPixels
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

  function onRelease(event: Event) {
    if (!ownsPointer(event)) {
      return;
    }

    activate(event);
    stop();
    options.onRelease(event, isActive);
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

  function onCancel(event: Event) {
    if (ownsPointer(event)) {
      cancel();
    }
  }

  const pointerOptions = {
    capture: true,
    passive: false,
    signal: listeners.signal,
  };

  target.addEventListener("pointermove", onMove, pointerOptions);
  target.addEventListener("pointerup", onRelease, pointerOptions);
  target.addEventListener("pointercancel", onCancel, pointerOptions);
  target.addEventListener("keydown", onKeyDown, { signal: listeners.signal });
  target.addEventListener("blur", cancel, { signal: listeners.signal });
  options.signal.addEventListener("abort", stop, { signal: listeners.signal });
}
