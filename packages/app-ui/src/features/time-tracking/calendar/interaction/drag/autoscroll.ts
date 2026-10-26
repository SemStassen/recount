import type { DragPoint } from "./drag-point.ts";

/** Distance from the scroller's top or bottom edge where scrolling starts. */
const EDGE_PIXELS = 48;

/** Scroll speed at the very edge, in pixels per millisecond. */
const MAX_SPEED_PIXELS_PER_MS = 0.35;

/** Longest frame step counted, so a stalled tab does not jump on resume. */
const MAX_FRAME_MS = 32;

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
    const elapsed = Math.min(MAX_FRAME_MS, now - previousFrame);
    previousFrame = now;

    if (options.canScroll(point)) {
      // -1 to 1: how far into the top or bottom edge zone the pointer is.
      const speed =
        point.clientY > rect.bottom - EDGE_PIXELS
          ? Math.min(
              1,
              (point.clientY - rect.bottom + EDGE_PIXELS) / EDGE_PIXELS
            )
          : -Math.min(
              1,
              Math.max(0, rect.top + EDGE_PIXELS - point.clientY) / EDGE_PIXELS
            );

      scroller.scrollTop += speed * elapsed * MAX_SPEED_PIXELS_PER_MS;
    }

    options.onFrame(point);

    if (isRunning) {
      frame = frames.request(tick);
    }
  }

  return { stop };
}
