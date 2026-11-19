import type { CalendarRectangle } from "./calendar-geometry.ts";

interface Point {
  readonly x: number;
  readonly y: number;
}

const squareCorner: Point = { x: 0, y: 0 };

function toRoundedPercent(value: number, extent: number) {
  return extent === 0
    ? 0
    : Math.round((value / extent) * 100_000_000) / 1_000_000;
}

/** Separate view-box radii keep corners circular when the SVG is stretched. */
function makeRoundedContourPath(points: ReadonlyArray<Point>, radius: Point) {
  const vertices = points.filter((point, index) => {
    const previous = points.at(index - 1) ?? point;
    const next = points[(index + 1) % points.length] ?? point;

    return !(
      (previous.x === point.x && point.x === next.x) ||
      (previous.y === point.y && point.y === next.y)
    );
  });

  const corners = vertices.map((point, index) => {
    const previous = vertices.at(index - 1) ?? point;
    const next = vertices[(index + 1) % vertices.length] ?? point;
    const incoming = { x: point.x - previous.x, y: point.y - previous.y };
    const outgoing = { x: next.x - point.x, y: next.y - point.y };
    const incomingRadius = incoming.x === 0 ? radius.y : radius.x;
    const outgoingRadius = outgoing.x === 0 ? radius.y : radius.x;

    // Short pieces must not let adjacent curves overlap.
    const scale = Math.min(
      1,
      incomingRadius > 0
        ? (Math.abs(incoming.x) + Math.abs(incoming.y)) / (2 * incomingRadius)
        : 1,
      outgoingRadius > 0
        ? (Math.abs(outgoing.x) + Math.abs(outgoing.y)) / (2 * outgoingRadius)
        : 1
    );

    const x = radius.x * scale;
    const y = radius.y * scale;
    const start = `${point.x - Math.sign(incoming.x) * x},${point.y - Math.sign(incoming.y) * y}`;
    const end = `${point.x + Math.sign(outgoing.x) * x},${point.y + Math.sign(outgoing.y) * y}`;
    const sweep = incoming.x * outgoing.y - incoming.y * outgoing.x > 0 ? 1 : 0;

    if (x <= 0 || y <= 0) {
      return `${point.x},${point.y}`;
    }

    return `${start} A ${x},${y} 0 0 ${sweep} ${end}`;
  });

  return `M ${corners.join(" L ")} Z`;
}

function makeSurfaceOutline(
  rectangles: ReadonlyArray<CalendarRectangle>,
  rightInsetPercent: number,
  cornerRadius: Point
) {
  const xs = [
    ...new Set(
      rectangles.flatMap((rect) => [
        rect.leftPercent,
        toRoundedPercent(rect.leftPercent + rect.widthPercent, 100),
      ])
    ),
  ].toSorted((a, b) => a - b);

  const ys = [
    ...new Set(
      rectangles.flatMap((rect) => [
        rect.topPercent,
        toRoundedPercent(rect.topPercent + rect.heightPercent, 100),
      ])
    ),
  ].toSorted((a, b) => a - b);

  const isCellOccupied = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= xs.length - 1 || y >= ys.length - 1) {
      return false;
    }

    const xStart = xs[x];
    const xEnd = xs[x + 1];
    const yStart = ys[y];
    const yEnd = ys[y + 1];

    if (
      xStart === undefined ||
      xEnd === undefined ||
      yStart === undefined ||
      yEnd === undefined
    ) {
      return false;
    }

    const middleX = (xStart + xEnd) / 2;
    const middleY = (yStart + yEnd) / 2;

    return rectangles.some(
      (rect) =>
        middleX > rect.leftPercent &&
        middleX < rect.leftPercent + rect.widthPercent &&
        middleY > rect.topPercent &&
        middleY < rect.topPercent + rect.heightPercent
    );
  };

  const edges = new Map<string, Array<string>>();
  const accentEdges: Array<string> = [];
  const point = (x: number, y: number) => `${xs[x]},${ys[y]}`;

  const addEdge = (start: string, end: string) => {
    const ends = edges.get(start) ?? [];
    ends.push(end);
    edges.set(start, ends);
  };

  let occupiedCells = 0;

  for (let y = 0; y < ys.length - 1; y += 1) {
    for (let x = 0; x < xs.length - 1; x += 1) {
      if (!isCellOccupied(x, y)) {
        continue;
      }

      occupiedCells += 1;

      if (!isCellOccupied(x, y - 1)) {
        addEdge(point(x, y), point(x + 1, y));
      }

      if (!isCellOccupied(x + 1, y)) {
        addEdge(point(x + 1, y), point(x + 1, y + 1));
      }

      if (!isCellOccupied(x, y + 1)) {
        addEdge(point(x + 1, y + 1), point(x, y + 1));
      }

      if (!isCellOccupied(x - 1, y)) {
        const start = point(x, y + 1);
        const end = point(x, y);
        addEdge(start, end);
        accentEdges.push(`M ${start} L ${end}`);
      }
    }
  }

  const takeEdge = (from: string) => {
    const ends = edges.get(from);
    const next = ends?.pop();

    if (!ends || next === undefined) {
      throw new Error("Calendar entry outline must form closed contours");
    }

    if (ends.length === 0) {
      edges.delete(from);
    }

    return next;
  };

  const contours: Array<string> = [];

  while (edges.size > 0) {
    const start = edges.keys().next().value;

    if (start === undefined) {
      break;
    }

    const points = [start];
    let current = takeEdge(start);

    while (current !== start) {
      points.push(current);
      current = takeEdge(current);
    }

    const vertices = points.map((vertex) => vertex.split(",").map(Number));

    const insetPoints = vertices.map(([x = 0, y = 0], index) => {
      const previous = vertices.at(index - 1);
      const next = vertices[(index + 1) % vertices.length];

      const isRightEdge =
        (previous?.[0] === x && (previous[1] ?? y) < y) ||
        (next?.[0] === x && (next[1] ?? y) > y);

      return { x: isRightEdge ? x - rightInsetPercent : x, y };
    });

    contours.push(makeRoundedContourPath(insetPoints, cornerRadius));
  }

  return {
    path: contours.join(" "),
    accentPath: accentEdges.join(" "),
    isRectangle: occupiedCells === (xs.length - 1) * (ys.length - 1),
  };
}

/** Joins the projected pieces. It does not fill skipped hours or collision gaps. */
export function makeCalendarEntrySurface(
  layoutPieces: ReadonlyArray<CalendarRectangle>,
  rightInsetPercent = 0,
  cornerRadius: Point = squareCorner
) {
  const topPercent = Math.min(...layoutPieces.map((piece) => piece.topPercent));

  const leftPercent = Math.min(
    ...layoutPieces.map((piece) => piece.leftPercent)
  );

  const heightPercent =
    Math.max(
      ...layoutPieces.map((piece) => piece.topPercent + piece.heightPercent)
    ) - topPercent;

  const widthPercent =
    Math.max(
      ...layoutPieces.map((piece) => piece.leftPercent + piece.widthPercent)
    ) - leftPercent;

  const rectangles = layoutPieces.map((piece) => {
    const rectangleTopPercent = toRoundedPercent(
      piece.topPercent - topPercent,
      heightPercent
    );

    const rectangleLeftPercent = toRoundedPercent(
      piece.leftPercent - leftPercent,
      widthPercent
    );

    return {
      topPercent: rectangleTopPercent,
      heightPercent:
        toRoundedPercent(
          piece.topPercent + piece.heightPercent - topPercent,
          heightPercent
        ) - rectangleTopPercent,
      leftPercent: rectangleLeftPercent,
      widthPercent:
        toRoundedPercent(
          piece.leftPercent + piece.widthPercent - leftPercent,
          widthPercent
        ) - rectangleLeftPercent,
    };
  });

  let [label] = rectangles;

  if (!label) {
    throw new Error(
      "A calendar entry surface requires at least one layout piece"
    );
  }

  for (const rectangle of rectangles) {
    if (
      rectangle.widthPercent * rectangle.heightPercent >
      label.widthPercent * label.heightPercent
    ) {
      label = rectangle;
    }
  }

  const shape = makeSurfaceOutline(rectangles, rightInsetPercent, cornerRadius);

  if (shape.isRectangle) {
    label = {
      topPercent: 0,
      heightPercent: 100,
      leftPercent: 0,
      widthPercent: 100,
    };
  }

  return {
    topPercent,
    leftPercent,
    heightPercent,
    widthPercent,
    label: {
      ...label,
      widthPercent: Math.max(0, label.widthPercent - rightInsetPercent),
    },
    ...shape,
  };
}

export type CalendarEntrySurface = ReturnType<typeof makeCalendarEntrySurface>;
