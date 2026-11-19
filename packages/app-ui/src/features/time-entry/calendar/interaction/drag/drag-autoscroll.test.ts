import { describe, expect, it, vi } from "vite-plus/test";

import { startDragAutoscroll } from "./drag-autoscroll.ts";
import type { AnimationFrames } from "./drag-autoscroll.ts";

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
  it("scrolls toward the edge the pointer is in, never jumps after a stall, and stops without leaked frames", () => {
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

    // The first frame arrives a second late, as after a stalled tab.
    time.tick(1000);
    const stalledStep = scroller.scrollTop;
    time.tick(1016);
    const frameStep = scroller.scrollTop - stalledStep;

    expect(frameStep).toBeGreaterThan(0);
    expect(stalledStep).toBeLessThanOrEqual(2 * frameStep);

    point = { clientX: 50, clientY: 4 };
    const bottomScrollTop = scroller.scrollTop;
    time.tick(1032);

    expect(scroller.scrollTop).toBeLessThan(bottomScrollTop);
    expect(onFrame).toHaveBeenCalledTimes(3);

    scroll.stop();
    time.tick(1048);

    expect(onFrame).toHaveBeenCalledTimes(3);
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

  it("schedules no further frame after onFrame throws", () => {
    const time = clock();

    startDragAutoscroll(
      {
        startedAt: 0,
        scroller: () => ({
          scrollTop: 0,
          getBoundingClientRect: () => ({ top: 0, bottom: 200 }),
        }),
        point: () => ({ clientX: 50, clientY: 100 }),
        canScroll: () => false,
        onFrame: () => {
          throw new Error("frame failed");
        },
      },
      time.frames
    );

    expect(() => {
      time.tick(16);
    }).toThrow("frame failed");
    expect(time.callbacks.size).toBe(0);
  });
});
