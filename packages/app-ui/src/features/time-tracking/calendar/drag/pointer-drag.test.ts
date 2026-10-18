import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import type { DragCancellation } from "./pointer-drag.ts";
import { startPointerDrag } from "./pointer-drag.ts";
import type { DragPointerEvent } from "./pointer-session.ts";

class TestPointerEvent extends Event {
  readonly pointerId = 1;
  readonly clientY = 0;
  readonly clientX: number;
  readonly buttons: number;
  constructor(type: string, clientX: number, buttons = 1) {
    super(type, { cancelable: true });
    this.clientX = clientX;
    this.buttons = buttons;
  }
}

class TestKeyboardEvent extends Event {
  readonly key = "Escape";
}

function setup() {
  const target = new EventTarget();
  let isCaptured = false;

  const capture = {
    setPointerCapture: vi.fn<() => void>(() => {
      isCaptured = true;
    }),
    hasPointerCapture: vi.fn<() => boolean>(() => isCaptured),
    releasePointerCapture: vi.fn<() => void>(() => {
      isCaptured = false;
    }),
  };

  const handlers = {
    onStart: vi.fn<(event: DragPointerEvent) => void>(),
    onMove: vi.fn<(event: DragPointerEvent) => void>(),
    onRelease: vi.fn<(event: DragPointerEvent, isActive: boolean) => void>(),
    onCancel: vi.fn<(reason: DragCancellation) => void>(),
  };

  const drag = startPointerDrag({
    target,
    capture,
    press: new TestPointerEvent("pointerdown", 0),
    ...handlers,
  });

  return { target, capture, handlers, drag };
}

describe("pointer drag lifetime", () => {
  beforeEach(() => {
    vi.stubGlobal("PointerEvent", TestPointerEvent);
    vi.stubGlobal("KeyboardEvent", TestKeyboardEvent);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("activates a quick release without movement events and never captures an already released pointer", () => {
    const { target, capture, handlers } = setup();
    const release = new TestPointerEvent("pointerup", 20, 0);
    target.dispatchEvent(release);
    expect(handlers.onStart).toHaveBeenCalledExactlyOnceWith(release);
    expect(handlers.onRelease).toHaveBeenCalledExactlyOnceWith(release, true);
    expect(handlers.onMove).not.toHaveBeenCalled();
    expect(capture.setPointerCapture).not.toHaveBeenCalled();
  });

  it("keeps clicks below the movement threshold", () => {
    const { target, handlers } = setup();
    target.dispatchEvent(new TestPointerEvent("pointermove", 3));
    const release = new TestPointerEvent("pointerup", 3, 0);
    target.dispatchEvent(release);
    expect(handlers.onStart).not.toHaveBeenCalled();
    expect(handlers.onRelease).toHaveBeenCalledExactlyOnceWith(release, false);
  });

  it("survives capture loss and completes only once", () => {
    const { target, capture, handlers } = setup();
    target.dispatchEvent(new TestPointerEvent("pointermove", 10));
    capture.releasePointerCapture();
    target.dispatchEvent(new Event("lostpointercapture"));
    target.dispatchEvent(new TestPointerEvent("pointermove", 20));
    const release = new TestPointerEvent("pointerup", 30, 0);
    target.dispatchEvent(release);
    target.dispatchEvent(new TestPointerEvent("pointermove", 40));
    expect(handlers.onStart).toHaveBeenCalledOnce();
    expect(handlers.onMove).toHaveBeenCalledTimes(2);
    expect(handlers.onRelease).toHaveBeenCalledExactlyOnceWith(release, true);
    expect(handlers.onCancel).not.toHaveBeenCalled();
  });

  it.each(["escape", "blur", "pointer"] as const)(
    "cancels on %s and removes all input listeners",
    (reason) => {
      const { target, handlers } = setup();
      target.dispatchEvent(new TestPointerEvent("pointermove", 10));

      if (reason === "escape") {
        target.dispatchEvent(new TestKeyboardEvent("keydown"));
      } else if (reason === "blur") {
        target.dispatchEvent(new Event("blur"));
      } else {
        target.dispatchEvent(new TestPointerEvent("pointercancel", 10));
      }

      target.dispatchEvent(new TestPointerEvent("pointerup", 30, 0));
      target.dispatchEvent(new Event("blur"));
      expect(handlers.onCancel).toHaveBeenCalledExactlyOnceWith(reason);
      expect(handlers.onRelease).not.toHaveBeenCalled();
    }
  );
});
