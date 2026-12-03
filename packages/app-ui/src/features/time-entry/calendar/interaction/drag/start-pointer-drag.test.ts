import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { startPointerDrag } from "./start-pointer-drag.ts";
import type { DragPointerEvent } from "./start-pointer-drag.ts";

class TestPointerEvent extends Event {
  readonly pointerId: number;
  readonly clientY = 0;
  readonly clientX: number;
  readonly buttons: number;
  constructor(type: string, clientX: number, buttons = 1, pointerId = 1) {
    super(type, { cancelable: true });
    this.pointerId = pointerId;
    this.clientX = clientX;
    this.buttons = buttons;
  }
}

class TestKeyboardEvent extends Event {
  readonly key = "Escape";
}

function setup(drag = new AbortController()) {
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
    onCancel: vi.fn<() => void>(),
  };

  startPointerDrag({
    target,
    capture,
    press: new TestPointerEvent("pointerdown", 0),
    signal: drag.signal,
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
    target.dispatchEvent(new TestPointerEvent("pointerup", 30, 0));
    target.dispatchEvent(new TestPointerEvent("pointermove", 40));
    expect(handlers.onStart).toHaveBeenCalledOnce();
    expect(handlers.onMove).toHaveBeenCalledTimes(2);
    expect(handlers.onRelease).toHaveBeenCalledExactlyOnceWith(release, true);
    expect(handlers.onCancel).not.toHaveBeenCalled();
  });

  it("finishes a released-button move when the original release was missed", () => {
    const { target, handlers } = setup();
    const release = new TestPointerEvent("pointermove", 20, 0);
    target.dispatchEvent(release);
    target.dispatchEvent(new TestPointerEvent("pointerup", 20, 0));
    expect(handlers.onRelease).toHaveBeenCalledExactlyOnceWith(release, true);
    expect(handlers.onMove).not.toHaveBeenCalled();
  });

  it("ignores unrelated pointers and still cancels the owning pointer", () => {
    const { target, handlers } = setup();
    target.dispatchEvent(new TestPointerEvent("pointercancel", 10, 1, 2));
    target.dispatchEvent(new TestPointerEvent("pointerup", 10, 0, 2));
    target.dispatchEvent(new TestPointerEvent("pointermove", 10, 1, 2));
    expect(handlers.onStart).not.toHaveBeenCalled();
    expect(handlers.onMove).not.toHaveBeenCalled();
    expect(handlers.onRelease).not.toHaveBeenCalled();
    expect(handlers.onCancel).not.toHaveBeenCalled();
    target.dispatchEvent(new TestPointerEvent("pointercancel", 10));
    target.dispatchEvent(new TestPointerEvent("pointerup", 10, 0));
    expect(handlers.onCancel).toHaveBeenCalledExactlyOnceWith();
    expect(handlers.onRelease).not.toHaveBeenCalled();
  });

  it("stops on abort and removes all input listeners without notifying cancellation", () => {
    const { target, capture, handlers, drag } = setup();
    target.dispatchEvent(new TestPointerEvent("pointermove", 10));
    drag.abort();
    target.dispatchEvent(new TestPointerEvent("pointermove", 20));
    target.dispatchEvent(new TestPointerEvent("pointerup", 20, 0));
    target.dispatchEvent(new TestPointerEvent("pointercancel", 20));
    target.dispatchEvent(new TestKeyboardEvent("keydown"));
    target.dispatchEvent(new Event("blur"));
    expect(capture.releasePointerCapture).toHaveBeenCalledExactlyOnceWith(1);
    expect(handlers.onMove).toHaveBeenCalledOnce();
    expect(handlers.onRelease).not.toHaveBeenCalled();
    expect(handlers.onCancel).not.toHaveBeenCalled();
  });

  it("never starts with a signal that is already aborted", () => {
    const drag = new AbortController();
    drag.abort();
    const { target, capture, handlers } = setup(drag);
    target.dispatchEvent(new TestPointerEvent("pointermove", 20));
    target.dispatchEvent(new TestPointerEvent("pointerup", 20, 0));
    expect(capture.setPointerCapture).not.toHaveBeenCalled();
    expect(handlers.onStart).not.toHaveBeenCalled();
    expect(handlers.onRelease).not.toHaveBeenCalled();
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
      expect(handlers.onCancel).toHaveBeenCalledExactlyOnceWith();
      expect(handlers.onRelease).not.toHaveBeenCalled();
    }
  );
});
