import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import type { CalendarPointerEvent } from "./calendar-pointer-session.ts";
import { trackCalendarPointer } from "./calendar-pointer-session.ts";

class TestPointerEvent extends Event {
  readonly pointerId: number;
  readonly buttons: number;
  readonly clientX = 120;
  readonly clientY = 250;

  constructor(type: string, pointerId: number, buttons: number) {
    super(type);
    this.pointerId = pointerId;
    this.buttons = buttons;
  }
}

function pointer(type: string, pointerId = 1, buttons = 1) {
  return new TestPointerEvent(type, pointerId, buttons);
}

function setup() {
  const target = new EventTarget();

  const handlers = {
    move: vi.fn<(event: CalendarPointerEvent) => void>(),
    release: vi.fn<(event: CalendarPointerEvent) => void>(),
    cancel: vi.fn<() => void>(),
  };

  const stop = trackCalendarPointer(target, 1, handlers);

  return { target, handlers, stop };
}

describe("calendar pointer session", () => {
  beforeEach(() => {
    vi.stubGlobal("PointerEvent", TestPointerEvent);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("continues through real capture loss and completes on the window release exactly once", () => {
    const { target, handlers } = setup();
    target.dispatchEvent(pointer("pointermove"));
    target.dispatchEvent(pointer("lostpointercapture"));
    target.dispatchEvent(pointer("pointermove"));
    target.dispatchEvent(pointer("pointerup", 1, 0));
    target.dispatchEvent(pointer("pointerup", 1, 0));
    target.dispatchEvent(pointer("pointermove"));
    expect(handlers.move).toHaveBeenCalledTimes(2);
    expect(handlers.release).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ clientX: 120, clientY: 250 })
    );
    expect(handlers.cancel).not.toHaveBeenCalled();
  });

  it("handles a quick release without any intervening move", () => {
    const { target, handlers } = setup();
    target.dispatchEvent(pointer("pointerup", 1, 0));
    expect(handlers.release).toHaveBeenCalledOnce();
    expect(handlers.move).not.toHaveBeenCalled();
  });

  it("finishes a released-button move if the original release was missed", () => {
    const { target, handlers } = setup();
    target.dispatchEvent(pointer("pointermove", 1, 0));
    target.dispatchEvent(pointer("pointerup", 1, 0));
    expect(handlers.release).toHaveBeenCalledOnce();
    expect(handlers.move).not.toHaveBeenCalled();
  });

  it("ignores unrelated pointers and still cancels the owning pointer", () => {
    const { target, handlers } = setup();
    target.dispatchEvent(pointer("pointercancel", 2));
    target.dispatchEvent(pointer("pointerup", 2, 0));
    target.dispatchEvent(pointer("pointermove", 2));
    expect(handlers.release).not.toHaveBeenCalled();
    expect(handlers.move).not.toHaveBeenCalled();
    target.dispatchEvent(pointer("pointercancel"));
    target.dispatchEvent(pointer("pointerup", 1, 0));
    expect(handlers.cancel).toHaveBeenCalledOnce();
    expect(handlers.release).not.toHaveBeenCalled();
  });

  it("removes listeners when a scope change, Escape, or blur stops the session", () => {
    const { target, handlers, stop } = setup();
    stop();
    stop();
    target.dispatchEvent(pointer("pointermove"));
    target.dispatchEvent(pointer("pointerup", 1, 0));
    expect(handlers.move).not.toHaveBeenCalled();
    expect(handlers.release).not.toHaveBeenCalled();
    expect(handlers.cancel).not.toHaveBeenCalled();
  });
});
