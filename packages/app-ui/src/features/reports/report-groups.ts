import type { HexColor, ProjectId } from "@recount/kernel";
import { Array, BigDecimal, Duration, Match, Order, Schema } from "effect";

import type {
  ClassifiableTime,
  Classification,
  ReportCatalog,
} from "./report-catalog.ts";

export const ReportGrouping = Schema.Literals([
  "project",
  "client",
  "activity",
  "workspaceMember",
]);

export type ReportGrouping = typeof ReportGrouping.Type;

export interface ReportGroup {
  readonly id: string;
  readonly name: string;
  readonly color: HexColor | null;
  readonly projectId: ProjectId | null;
  readonly duration: Duration.Duration;
  readonly billableDuration: Duration.Duration;
  /** The sum of the entries' rounded amounts, so it matches the CSV. */
  readonly billableAmount: BigDecimal.BigDecimal;
  readonly share: number | null;
  readonly subGroups: ReadonlyArray<ReportGroup>;
}

// A Project belongs to one Client, so nothing nests a Client under a Project.
const levelsByGrouping = {
  project: ["project", "activity"],
  client: ["client", "project", "activity"],
  activity: ["activity", "project"],
  workspaceMember: ["workspaceMember", "project", "activity"],
} satisfies Record<ReportGrouping, ReadonlyArray<ReportGrouping>>;

const noAmount = BigDecimal.fromBigInt(0n);

export function groupReportTime(
  time: ReadonlyArray<ClassifiableTime>,
  grouping: ReportGrouping,
  catalog: ReportCatalog
) {
  const groups = groupLevel(
    time.map(catalog.classify),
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
    timeEntryCount: Array.reduce(
      time,
      0,
      (count, row) => count + row.entryCount
    ),
  };
}

function groupLevel(
  entries: ReadonlyArray<Classification>,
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
      readonly projectId: ProjectId | null;
      readonly entries: Array<Classification>;
    }
  >();

  for (const entry of entries) {
    const { id, name, color } = dimension(level, entry);
    const key = `${parentId}/${level}:${id ?? "none"}`;
    const bucket = buckets.get(key);

    if (bucket === undefined) {
      buckets.set(key, {
        name,
        color,
        projectId: level === "project" ? (entry.project?.id ?? null) : null,
        entries: [entry],
      });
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

      if (entry.isBillable) {
        billableDuration = Duration.sum(billableDuration, entry.duration);
      }

      amount = BigDecimal.sum(amount, entry.billableAmount);
    }

    const [nextLevel] = nextLevels;

    // A level where everything is unassigned would only repeat its parent.
    const splitsFurther =
      nextLevel !== undefined &&
      bucket.entries.some((entry) => dimension(nextLevel, entry).id !== null);

    return {
      id,
      name: bucket.name,
      color: bucket.color,
      projectId: bucket.projectId,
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

function dimension(level: ReportGrouping, classification: Classification) {
  const { workspaceMember, project, client, activity } = classification;

  return Match.value(level).pipe(
    Match.when("workspaceMember", () => ({
      id: workspaceMember?.id ?? null,
      name: workspaceMember?.username ?? "Unknown member",
      color: null,
    })),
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
