export interface DragPoint {
  readonly clientX: number;
  readonly clientY: number;
}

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

/** Own frame scheduling and edge scrolling; the feature decides where a drop is valid. */
export function startDragAutoscroll(
  options: {
    readonly startedAt: number;
    readonly scroller: () => DragScroller | null;
    readonly point: () => DragPoint;
    readonly canScroll: (point: DragPoint) => boolean;
    readonly onFrame: (point: DragPoint) => boolean;
  },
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
    const elapsed = Math.min(32, now - previousFrame);
    previousFrame = now;

    if (options.canScroll(point)) {
      const edge = 48;

      const speed =
        point.clientY > rect.bottom - edge
          ? Math.min(1, (point.clientY - rect.bottom + edge) / edge)
          : -Math.min(1, Math.max(0, rect.top + edge - point.clientY) / edge);

      scroller.scrollTop += speed * elapsed * 0.35;
    }

    if (!options.onFrame(point)) {
      stop();

      return;
    }

    if (isRunning) {
      frame = frames.request(tick);
    }
  }

  return { stop };
}
