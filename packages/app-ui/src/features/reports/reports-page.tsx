import { useAtom, useAtomValue } from "@effect/atom-react";
import type { TimeEntry } from "@recount/domain/time-entry";
import { timeRangeContains } from "@recount/kernel";
import type { TimeRange } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";
import { useToastManager } from "@recount/ui/toast";
import { $fontSize, $fontWeight } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { listTimeEntriesQuery } from "#atoms/time-entry.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderRow,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { startOfDayInZone, weekdayIndex } from "#lib/date-time.ts";
import { sharedFailureMessage } from "#lib/failure-message.ts";
import { runForkTrackEvent } from "#runtime/runtime.ts";

import { formatTimeEntriesCsv } from "./format-time-entries-csv.ts";
import { makeReportCatalog } from "./report-catalog.ts";
import type { ReportGrouping } from "./report-groups.ts";
import { ReportSummary } from "./report-summary.tsx";
import { reportViewAtom, shownDayAtom } from "./reports-state.ts";
import type { ReportPeriod } from "./reports-state.ts";

const periodItems = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] satisfies ReadonlyArray<{ value: ReportPeriod; label: string }>;

const groupingItems = [
  { value: "project", label: "By project" },
  { value: "client", label: "By client" },
  { value: "activity", label: "By activity" },
] satisfies ReadonlyArray<{ value: ReportGrouping; label: string }>;

const styles = stylex.create({
  navigation: {
    alignItems: "center",
    display: "flex",
  },
  title: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
});

export function ReportsPage() {
  const workspace = useWorkspace();
  const workspaceId = useWorkspaceId();
  const [view, setView] = useAtom(reportViewAtom);
  const { period, grouping } = view;
  const [shownDay, setShownDay] = useAtom(shownDayAtom);
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const toastManager = useToastManager();
  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

  const projects = useWorkspaceQuerySuspense(listProjectsQuery);
  const clients = useWorkspaceQuerySuspense(listClientsQuery);
  const activities = useWorkspaceQuerySuspense(listActivitiesQuery);
  const billing = useWorkspaceQuerySuspense(getViewableBillingQuery);

  const catalog = makeReportCatalog({
    billing,
    projects,
    clients,
    activities,
    workspaceTimeZone: workspace.timeZone,
  });

  const zone = DateTime.zoneMakeLocal();
  const today = startOfDayInZone(nowUtc, zone);

  const start =
    period === "week"
      ? DateTime.startOf(shownDay ?? today, "week", {
          weekStartsOn: weekdayIndex[weekStartsOn],
        })
      : DateTime.startOf(shownDay ?? today, "month");

  const step = period === "week" ? { weeks: 1 } : { months: 1 };
  // Normalize after calendar addition: a skipped midnight must not carry into the next start.
  const end = DateTime.startOf(DateTime.add(start, step), "day");
  const lastDay = DateTime.subtract(end, { days: 1 });

  const range: TimeRange = {
    start: DateTime.toUtc(start),
    end: DateTime.toUtc(end),
  };

  const includesToday = timeRangeContains(range, today);

  const timeEntriesQuery = listTimeEntriesQuery(workspaceId, range);

  const timeEntriesResult = useAtomValue(timeEntriesQuery);

  // The list also holds entries crossing the period's edges. One counts whole in the period it
  // starts in.
  const startsInPeriod = (entry: TimeEntry) =>
    timeRangeContains(range, entry.interval.start);

  const handleExport = () => {
    const timeEntries = AsyncResult.value(timeEntriesResult);

    if (Option.isNone(timeEntries)) {
      if (AsyncResult.isFailure(timeEntriesResult)) {
        toastManager.add({
          type: "error",
          title: "Couldn't export time entries",
          description: sharedFailureMessage(timeEntriesResult.cause),
        });
      }

      return;
    }

    const csv = formatTimeEntriesCsv(
      timeEntries.value.filter(startsInPeriod),
      catalog,
      zone
    );

    // The byte order mark makes Excel read the file as UTF-8.
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" })
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = `recount-time-entries-${DateTime.formatIsoDate(start)}-to-${DateTime.formatIsoDate(lastDay)}.csv`;
    link.click();
    runForkTrackEvent({ name: "report_exported" });
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  };

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderRow>
          <AppPageHeaderStart>
            <AppBreadcrumbs page="Reports" />
            <h1 {...stylex.props(styles.title)}>
              {period === "month"
                ? DateTime.format(start, { month: "long", year: "numeric" })
                : `${DateTime.format(start, { month: "short", day: "numeric" })} – ${DateTime.format(lastDay, { month: "short", day: "numeric", year: "numeric" })}`}
            </h1>
            <div {...stylex.props(styles.navigation)}>
              <Button
                aria-label={`Previous ${period}`}
                size="icon-sm"
                variant="ghost"
                onClick={() => {
                  setShownDay(DateTime.subtract(start, step));
                }}
              >
                <Icons.ChevronLeft />
              </Button>
              <Button
                aria-label={`Next ${period}`}
                size="icon-sm"
                variant="ghost"
                onClick={() => {
                  setShownDay(end);
                }}
              >
                <Icons.ChevronRight />
              </Button>
              {includesToday ? null : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setShownDay(null);
                  }}
                >
                  {period === "week" ? "This week" : "This month"}
                </Button>
              )}
            </div>
          </AppPageHeaderStart>
          <AppPageHeaderEnd>
            <Select
              items={periodItems}
              value={period}
              onValueChange={(next: ReportPeriod | null) => {
                if (next !== null) {
                  setView({ ...view, period: next });
                }
              }}
            >
              <SelectTrigger aria-label="Period">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {periodItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    <SelectItemText>{item.label}</SelectItemText>
                    <SelectItemIndicator />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              items={groupingItems}
              value={grouping}
              onValueChange={(next: ReportGrouping | null) => {
                if (next !== null) {
                  setView({ ...view, grouping: next });
                }
              }}
            >
              <SelectTrigger aria-label="Group time">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {groupingItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    <SelectItemText>{item.label}</SelectItemText>
                    <SelectItemIndicator />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="secondary"
              disabled={AsyncResult.isInitial(timeEntriesResult)}
              onClick={handleExport}
            >
              <Icons.Download />
            </Button>
          </AppPageHeaderEnd>
        </AppPageHeaderRow>
      </AppPageHeader>
      <AppPageContent width="wide">
        <QueryResult
          query={timeEntriesQuery}
          failureTitle="Couldn't load the report"
        >
          {(timeEntries) => (
            <ReportSummary
              timeEntries={timeEntries.filter(startsInPeriod)}
              grouping={grouping}
              catalog={catalog}
            />
          )}
        </QueryResult>
      </AppPageContent>
    </AppPage>
  );
}
