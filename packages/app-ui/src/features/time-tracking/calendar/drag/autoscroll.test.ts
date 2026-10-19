import { describe, expect, it, vi } from "vite-plus/test";

import { startDragAutoscroll } from "./autoscroll.ts";
import type { AnimationFrames } from "./autoscroll.ts";

function clock() {
  const callbacks = new Map<number, (now: number) => void>();
  let id = 0;

  const frames: AnimationFrames = {
    request: (callback) => {
      id += 1;
      callbacks.set(id, callback);

      return id;
    },
    cancel: (frame) => {
      callbacks.delete(frame);
    },
  };

  return {
    frames,
    callbacks,
    tick(now: number) {
      const next = [...callbacks.values()];
      callbacks.clear();

      for (const frame of next) {
        frame(now);
      }
    },
  };
}

describe("drag autoscroll", () => {
  it("scrolls at either edge using bounded frame time and stops without leaked frames", () => {
    const time = clock();

    const scroller = {
      scrollTop: 0,
      getBoundingClientRect: () => ({ top: 0, bottom: 200 }),
    };

    let point = { clientX: 50, clientY: 196 };
    const onFrame = vi.fn<() => void>();

    const scroll = startDragAutoscroll(
      {
        startedAt: 0,
        scroller: () => scroller,
        point: () => point,
        canScroll: () => true,
        onFrame,
      },
      time.frames
    );

    time.tick(1000);
    expect(scroller.scrollTop).toBeCloseTo((44 / 48) * 32 * 0.35);
    point = { clientX: 50, clientY: 4 };
    time.tick(1016);
    expect(scroller.scrollTop).toBeCloseTo((44 / 48) * 16 * 0.35);
    expect(onFrame).toHaveBeenCalledTimes(2);
    scroll.stop();
    time.tick(1032);
    expect(onFrame).toHaveBeenCalledTimes(2);
    expect(time.callbacks.size).toBe(0);
  });

  it("keeps invalid drops from scrolling and stops when the feature cancels", () => {
    const time = clock();

    const scroller = {
      scrollTop: 0,
      getBoundingClientRect: () => ({ top: 0, bottom: 200 }),
    };

    const onFrame = vi.fn<() => void>();

    const scroll = startDragAutoscroll(
      {
        startedAt: 0,
        scroller: () => scroller,
        point: () => ({ clientX: 0, clientY: 199 }),
        canScroll: () => false,
        onFrame,
      },
      time.frames
    );

    time.tick(16);
    scroll.stop();
    time.tick(32);
    expect(scroller.scrollTop).toBe(0);
    expect(onFrame).toHaveBeenCalledOnce();
    expect(time.callbacks.size).toBe(0);
  });
});
