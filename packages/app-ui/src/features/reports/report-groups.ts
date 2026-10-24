import type { HexColor } from "@recount/kernel";
import { Array, Duration, Match, Order } from "effect";

import type { TimeEntryTotal } from "#atoms/time-tracking.ts";

import { resolveClassification } from "./report-catalog.ts";
import type { ReportCatalog } from "./report-catalog.ts";
import type { ReportGrouping } from "./report-period.ts";

export interface ReportGroup {
  readonly id: string;
  readonly name: string;
  readonly color: HexColor | null;
  readonly duration: Duration.Duration;
  readonly billableDuration: Duration.Duration;
  readonly share: number;
  readonly subGroups: ReadonlyArray<ReportGroup>;
}

type Classification = ReturnType<typeof resolveClassification>;

interface ClassifiedTotal {
  readonly classification: Classification;
  readonly duration: Duration.Duration;
  readonly billableDuration: Duration.Duration;
}

// A Project belongs to one Client, so nothing nests a Client under a Project.
const levelsByGrouping = {
  project: ["project", "activity"],
  client: ["client", "project", "activity"],
  activity: ["activity", "project"],
} satisfies Record<ReportGrouping, ReadonlyArray<ReportGrouping>>;

function dimension(level: ReportGrouping, classification: Classification) {
  const { project, client, activity } = classification;

  return Match.value(level).pipe(
    Match.when("project", () => ({
      id: project?.id ?? null,
      name: project?.name ?? "No project",
      color: project?.color ?? null,
    })),
    Match.when("client", () => ({
      id: client?.id ?? null,
      name: client?.name ?? "No client",
      color: null,
    })),
    Match.when("activity", () => ({
      id: activity?.id ?? null,
      name: activity?.name ?? "No activity",
      color: null,
    })),
    Match.exhaustive
  );
}

function groupLevel(
  totals: ReadonlyArray<ClassifiedTotal>,
  [level, ...nextLevels]: ReadonlyArray<ReportGrouping>,
  parentId: string,
  overallDuration: Duration.Duration
): ReadonlyArray<ReportGroup> {
  if (level === undefined) {
    return [];
  }

  const buckets = new Map<
    string,
    {
      readonly name: string;
      readonly color: HexColor | null;
      readonly totals: Array<ClassifiedTotal>;
    }
  >();

  for (const total of totals) {
    const { id, name, color } = dimension(level, total.classification);
    const key = `${parentId}/${level}:${id ?? "none"}`;
    const bucket = buckets.get(key);

    if (bucket === undefined) {
      buckets.set(key, { name, color, totals: [total] });
    } else {
      bucket.totals.push(total);
    }
  }

  const groups = Array.fromIterable(buckets).map(([id, bucket]) => {
    let duration = Duration.zero;
    let billableDuration = Duration.zero;

    for (const total of bucket.totals) {
      duration = Duration.sum(duration, total.duration);
      billableDuration = Duration.sum(billableDuration, total.billableDuration);
    }

    const [nextLevel] = nextLevels;

    // A level where everything is unassigned would only repeat its parent.
    const splitsFurther =
      nextLevel !== undefined &&
      bucket.totals.some(
        (total) => dimension(nextLevel, total.classification).id !== null
      );

    return {
      id,
      name: bucket.name,
      color: bucket.color,
      duration,
      billableDuration,
      share: Duration.isZero(overallDuration)
        ? 0
        : Duration.toMillis(duration) / Duration.toMillis(overallDuration),
      subGroups: splitsFurther
        ? groupLevel(bucket.totals, nextLevels, id, overallDuration)
        : [],
    };
  });

  return Array.sort(
    groups,
    Order.mapInput(
      Order.flip(Duration.Order),
      (group: ReportGroup) => group.duration
    )
  );
}

export function groupTotals(
  totals: ReadonlyArray<TimeEntryTotal>,
  grouping: ReportGrouping,
  catalog: ReportCatalog
) {
  let duration = Duration.zero;
  let billableDuration = Duration.zero;
  let timeEntryCount = 0;

  const classified = totals.map((total) => {
    const classification = resolveClassification(catalog, total);
    const billable = classification.isBillable ? total.duration : Duration.zero;

    duration = Duration.sum(duration, total.duration);
    billableDuration = Duration.sum(billableDuration, billable);
    timeEntryCount += total.timeEntryCount;

    return {
      classification,
      duration: total.duration,
      billableDuration: billable,
    };
  });

  return {
    groups: groupLevel(
      classified,
      levelsByGrouping[grouping],
      "report",
      duration
    ),
    duration,
    billableDuration,
    timeEntryCount,
  };
}
