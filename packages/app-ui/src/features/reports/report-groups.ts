import type { HexColor } from "@recount/kernel";
import { Array, Duration, Match, Order, Schema } from "effect";

import type { TimeEntryTotal } from "#atoms/time-tracking.ts";

import { resolveClassification } from "./report-catalog.ts";
import type { ReportCatalog } from "./report-catalog.ts";

export const ReportGrouping = Schema.Literals([
  "project",
  "client",
  "activity",
]);

export type ReportGrouping = typeof ReportGrouping.Type;

export interface ReportGroup {
  readonly id: string;
  readonly name: string;
  readonly color: HexColor | null;
  readonly duration: Duration.Duration;
  readonly billableDuration: Duration.Duration;
  readonly share: number | null;
  readonly subGroups: ReadonlyArray<ReportGroup>;
}

type Classification = ReturnType<typeof resolveClassification>;

type ClassifiedTotal = TimeEntryTotal & {
  readonly classification: Classification;
};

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
  parentId: string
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

      if (total.classification.isBillable) {
        billableDuration = Duration.sum(billableDuration, total.duration);
      }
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
      share: null,
      subGroups: splitsFurther ? groupLevel(bucket.totals, nextLevels, id) : [],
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
  const groups = groupLevel(
    totals.map((total) => ({
      ...total,
      classification: resolveClassification(catalog, total),
    })),
    levelsByGrouping[grouping],
    "report"
  );

  let duration = Duration.zero;
  let billableDuration = Duration.zero;

  for (const group of groups) {
    duration = Duration.sum(duration, group.duration);
    billableDuration = Duration.sum(billableDuration, group.billableDuration);
  }

  let timeEntryCount = 0;

  for (const total of totals) {
    timeEntryCount += total.timeEntryCount;
  }

  return {
    groups: groups.map((group) => ({
      ...group,
      share: Duration.isZero(duration)
        ? 0
        : Duration.toMillis(group.duration) / Duration.toMillis(duration),
    })),
    duration,
    billableDuration,
    timeEntryCount,
  };
}
