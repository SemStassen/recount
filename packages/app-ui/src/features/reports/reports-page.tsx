import { useAtomValue } from "@effect/atom-react";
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
import { $fontSize, $fontWeight } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi } from "@tanstack/react-router";
import { DateTime, Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import {
  listTimeEntriesQuery,
  listTimeEntryTotalsQuery,
} from "#atoms/time-tracking.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import {
  useWorkspaceAtomSuspense,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { startOfDayInZone } from "#lib/utils/date-time.ts";

import type { ReportCatalog } from "./report-catalog.ts";
import {
  formatReportRange,
  reportRange,
  shiftReportRange,
} from "./report-period.ts";
import type { ReportGrouping, ReportPeriod } from "./report-period.ts";
import { ReportSummary } from "./report-summary.tsx";
import { timeEntriesCsv } from "./time-entries-csv.ts";

const reportsRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/reports/"
);

const periodItems = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] satisfies ReadonlyArray<{ value: ReportPeriod; label: string }>;

const groupingItems = [
  { value: "project", label: "By project" },
  { value: "client", label: "By client" },
  { value: "activity", label: "By activity" },
] satisfies ReadonlyArray<{ value: ReportGrouping; label: string }>;

export function ReportsPage() {
  const { period, date, grouping } = reportsRoute.useSearch();
  const navigate = reportsRoute.useNavigate();
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);

  const catalog: ReportCatalog = {
    projects: new Map(projects.map((project) => [project.id, project])),
    clients: new Map(clients.map((client) => [client.id, client])),
    activities: new Map(activities.map((activity) => [activity.id, activity])),
  };

  const zone = DateTime.zoneMakeLocal();
  const today = startOfDayInZone(nowUtc, zone);

  const range = reportRange(
    date === undefined
      ? today
      : DateTime.makeZoned(date, {
          timeZone: zone,
          adjustForTimeZone: true,
        }).pipe(Option.getOrElse(() => today)),
    period,
    weekStartsOn
  );

  const includesToday =
    !DateTime.isLessThan(today, range.start) &&
    DateTime.isLessThan(today, range.end);

  const totalsResult = useWorkspaceAtomValue((workspaceId) =>
    listTimeEntryTotalsQuery(workspaceId, {
      start: DateTime.toUtc(range.start),
      end: DateTime.toUtc(range.end),
    })
  );

  const timeEntries = AsyncResult.value(
    useWorkspaceAtomValue(listTimeEntriesQuery)
  );

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Reports" />
          <h1 {...stylex.props(styles.title)}>
            {formatReportRange(range, period)}
          </h1>
          <div {...stylex.props(styles.navigation)}>
            <Button
              aria-label={`Previous ${period}`}
              size="icon-sm"
              variant="ghost"
              onClick={() => {
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    date: DateTime.formatIsoDate(
                      shiftReportRange(range, period, weekStartsOn, -1).start
                    ),
                  }),
                });
              }}
            >
              <Icons.ChevronLeft />
            </Button>
            <Button
              aria-label={`Next ${period}`}
              size="icon-sm"
              variant="ghost"
              onClick={() => {
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    date: DateTime.formatIsoDate(
                      shiftReportRange(range, period, weekStartsOn, 1).start
                    ),
                  }),
                });
              }}
            >
              <Icons.ChevronRight />
            </Button>
            {includesToday ? null : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  void navigate({
                    search: (previous) => ({ ...previous, date: undefined }),
                  });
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
                void navigate({
                  search: (previous) => ({ ...previous, period: next }),
                });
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
                void navigate({
                  search: (previous) => ({ ...previous, grouping: next }),
                });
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
            disabled={Option.isNone(timeEntries)}
            onClick={() => {
              if (Option.isNone(timeEntries)) {
                return;
              }

              const csv = timeEntriesCsv(
                timeEntries.value.filter(
                  (entry) =>
                    !DateTime.isLessThan(entry.startedAt, range.start) &&
                    DateTime.isLessThan(entry.startedAt, range.end)
                ),
                catalog,
                zone
              );

              // The byte order mark makes Excel read the file as UTF-8.
              const url = URL.createObjectURL(
                new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" })
              );

              const link = document.createElement("a");
              link.href = url;
              link.download = `recount-time-entries-${DateTime.formatIsoDate(range.start)}-to-${DateTime.formatIsoDate(DateTime.subtract(range.end, { days: 1 }))}.csv`;
              link.click();
              setTimeout(() => {
                URL.revokeObjectURL(url);
              }, 0);
            }}
          >
            <Icons.Download />
            Export CSV
          </Button>
        </AppPageHeaderEnd>
      </AppPageHeader>
      <AppPageContent width="wide">
        <QueryResult
          result={totalsResult}
          failureTitle="Couldn't load the report"
        >
          {(totals) => (
            <ReportSummary
              totals={totals}
              grouping={grouping}
              catalog={catalog}
            />
          )}
        </QueryResult>
      </AppPageContent>
    </AppPage>
  );
}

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
