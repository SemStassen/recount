export interface CalendarPointerEvent extends Event {
  readonly pointerId: number;
  readonly buttons: number;
  readonly clientX: number;
  readonly clientY: number;
}

function isPointerEvent(event: Event): event is CalendarPointerEvent {
  return event instanceof PointerEvent;
}

interface CalendarPointerHandlers {
  readonly move: (event: CalendarPointerEvent) => void;
  readonly release: (event: CalendarPointerEvent) => void;
  readonly cancel: () => void;
}

/** Own one pointer's native stream, independently of any element's capture. */
export function trackCalendarPointer(
  target: EventTarget,
  pointerId: number,
  handlers: CalendarPointerHandlers
) {
  let isTracking = true;
  const options = { capture: true, passive: false };

  function stop() {
    if (!isTracking) {
      return;
    }

    isTracking = false;
    target.removeEventListener("pointermove", onMove, options);
    target.removeEventListener("pointerup", onRelease, options);
    target.removeEventListener("pointercancel", onCancel, options);
  }

  function onRelease(event: Event) {
    if (
      !isTracking ||
      !isPointerEvent(event) ||
      event.pointerId !== pointerId
    ) {
      return;
    }

    stop();
    handlers.release(event);
  }

  function onMove(event: Event) {
    if (
      !isTracking ||
      !isPointerEvent(event) ||
      event.pointerId !== pointerId
    ) {
      return;
    }

    // `buttons` is a bitmask; its least significant bit is the primary button.
    if (event.buttons % 2 === 0) {
      onRelease(event);
    } else {
      handlers.move(event);
    }
  }

  function onCancel(event: Event) {
    if (
      !isTracking ||
      !isPointerEvent(event) ||
      event.pointerId !== pointerId
    ) {
      return;
    }

    stop();
    handlers.cancel();
  }

  target.addEventListener("pointermove", onMove, options);
  target.addEventListener("pointerup", onRelease, options);
  target.addEventListener("pointercancel", onCancel, options);

  return stop;
}
