import type { DragPoint } from "./drag-point.ts";

const edgePixels = 48;

/** Scroll speed at the very edge, in pixels per millisecond. */
const maxSpeedPixelsPerMillis = 0.35;

/** Longest frame step counted, so a stalled tab does not jump on resume. */
const maxFrameMillis = 32;

interface DragScroller {
  scrollTop: number;
  readonly getBoundingClientRect: () => {
    readonly top: number;
    readonly bottom: number;
  };
}

export interface AnimationFrames {
  readonly request: (callback: (now: number) => void) => number;
  readonly cancel: (id: number) => void;
}

const browserFrames: AnimationFrames = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (id) => {
    cancelAnimationFrame(id);
  },
};

interface DragAutoscrollOptions {
  readonly startedAt: number;
  readonly scroller: () => DragScroller | null;
  readonly point: () => DragPoint;
  readonly canScroll: (point: DragPoint) => boolean;
  readonly onFrame: (point: DragPoint) => void;
}

/** Schedules frames and scrolls at the edges. The feature decides where a drop is valid. */
export function startDragAutoscroll(
  options: DragAutoscrollOptions,
  frames: AnimationFrames = browserFrames
) {
  let isRunning = true;
  let previousFrame = options.startedAt;
  // oxlint-disable-next-line eslint/no-use-before-define -- Each tick requests the next frame, so the first request and tick refer to each other.
  let frame = frames.request(tick);

  function stop() {
    isRunning = false;
    frames.cancel(frame);
  }

  function tick(now: number) {
    if (!isRunning) {
      return;
    }

    const scroller = options.scroller();

    if (!scroller) {
      stop();

      return;
    }

    const point = options.point();
    const rect = scroller.getBoundingClientRect();
    const elapsed = Math.min(maxFrameMillis, now - previousFrame);
    previousFrame = now;

    if (options.canScroll(point)) {
      // -1 to 1: how far into the top or bottom edge zone the pointer is.
      const speed =
        point.clientY > rect.bottom - edgePixels
          ? Math.min(1, (point.clientY - rect.bottom + edgePixels) / edgePixels)
          : -Math.min(
              1,
              Math.max(0, rect.top + edgePixels - point.clientY) / edgePixels
            );

      scroller.scrollTop += speed * elapsed * maxSpeedPixelsPerMillis;
    }

    options.onFrame(point);

    // oxlint-disable-next-line typescript/no-unnecessary-condition -- onFrame can call stop(), which TypeScript does not see.
    if (isRunning) {
      frame = frames.request(tick);
    }
  }

  return { stop };
}
