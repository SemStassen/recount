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
  /** Fraction of the report's whole duration, from 0 to 1. */
  readonly share: number;
}

/** Rolls the server's per-Project-and-Activity totals up to one row per group, largest first. */
export function groupTotals(
  totals: ReadonlyArray<TimeEntryTotal>,
  grouping: ReportGrouping,
  catalog: ReportCatalog
) {
  const groups = new Map<string, Omit<ReportGroup, "share">>();
  let duration = Duration.zero;
  let billableDuration = Duration.zero;
  let timeEntryCount = 0;

  for (const total of totals) {
    const { project, client, activity, isBillable } = resolveClassification(
      catalog,
      total
    );

    const group = Match.value(grouping).pipe(
      Match.when("project", () => ({
        id: project?.id ?? "none",
        name: project?.name ?? "No project",
        color: project?.color ?? null,
      })),
      Match.when("client", () => ({
        id: client?.id ?? "none",
        name: client?.name ?? "No client",
        color: null,
      })),
      Match.when("activity", () => ({
        id: activity?.id ?? "none",
        name: activity?.name ?? "No activity",
        color: null,
      })),
      Match.exhaustive
    );

    const billable = isBillable ? total.duration : Duration.zero;
    const current = groups.get(group.id);

    groups.set(group.id, {
      ...group,
      duration: Duration.sum(
        current?.duration ?? Duration.zero,
        total.duration
      ),
      billableDuration: Duration.sum(
        current?.billableDuration ?? Duration.zero,
        billable
      ),
    });

    duration = Duration.sum(duration, total.duration);
    billableDuration = Duration.sum(billableDuration, billable);
    timeEntryCount += total.timeEntryCount;
  }

  const rows = Array.sort(
    Array.fromIterable(groups.values()).map((group) => ({
      ...group,
      // Zero-length Time Entries can make the whole period zero.
      share: Duration.isZero(duration)
        ? 0
        : Duration.toMillis(group.duration) / Duration.toMillis(duration),
    })),
    Order.mapInput(
      Order.flip(Duration.Order),
      (group: ReportGroup) => group.duration
    )
  );

  return { rows, duration, billableDuration, timeEntryCount };
}
