import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import type { HexColor } from "@recount/kernel";
import {
  Array,
  BigDecimal,
  DateTime,
  Duration,
  Match,
  Order,
  Schema,
} from "effect";

import type { Classification, ReportCatalog } from "./report-catalog.ts";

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
  /** The sum of the entries' rounded amounts, so it matches the CSV. */
  readonly billableAmount: BigDecimal.BigDecimal;
  readonly share: number | null;
  readonly subGroups: ReadonlyArray<ReportGroup>;
}

interface ClassifiedEntry {
  readonly duration: Duration.Duration;
  readonly classification: Classification;
}

const noAmount = BigDecimal.fromBigInt(0n);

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
  entries: ReadonlyArray<ClassifiedEntry>,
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
      readonly entries: Array<ClassifiedEntry>;
    }
  >();

  for (const entry of entries) {
    const { id, name, color } = dimension(level, entry.classification);
    const key = `${parentId}/${level}:${id ?? "none"}`;
    const bucket = buckets.get(key);

    if (bucket === undefined) {
      buckets.set(key, { name, color, entries: [entry] });
    } else {
      bucket.entries.push(entry);
    }
  }

  const groups = Array.fromIterable(buckets).map(([id, bucket]) => {
    let duration = Duration.zero;
    let billableDuration = Duration.zero;
    let amount = noAmount;

    for (const entry of bucket.entries) {
      duration = Duration.sum(duration, entry.duration);

      if (entry.classification.isBillable) {
        billableDuration = Duration.sum(billableDuration, entry.duration);
      }

      amount = BigDecimal.sum(amount, entry.classification.amount);
    }

    const [nextLevel] = nextLevels;

    // A level where everything is unassigned would only repeat its parent.
    const splitsFurther =
      nextLevel !== undefined &&
      bucket.entries.some(
        (entry) => dimension(nextLevel, entry.classification).id !== null
      );

    return {
      id,
      name: bucket.name,
      color: bucket.color,
      duration,
      billableDuration,
      billableAmount: amount,
      share: null,
      subGroups: splitsFurther
        ? groupLevel(bucket.entries, nextLevels, id)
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

export function groupTimeEntries(
  timeEntries: ReadonlyArray<CompletedTimeEntry>,
  grouping: ReportGrouping,
  catalog: ReportCatalog
) {
  const groups = groupLevel(
    timeEntries.map((timeEntry) => ({
      duration: DateTime.distance(timeEntry.startedAt, timeEntry.stoppedAt),
      classification: catalog.classify(timeEntry),
    })),
    levelsByGrouping[grouping],
    "report"
  );

  let duration = Duration.zero;
  let billableDuration = Duration.zero;
  let amount = noAmount;

  for (const group of groups) {
    duration = Duration.sum(duration, group.duration);
    billableDuration = Duration.sum(billableDuration, group.billableDuration);
    amount = BigDecimal.sum(amount, group.billableAmount);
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
    billableAmount: amount,
    timeEntryCount: timeEntries.length,
  };
}
