import { useAtom, useAtomValue } from "@effect/atom-react";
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
import { $fontSize, $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Exit } from "effect";
import { AsyncResult, AtomRegistry } from "effect/reactivity";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import {
  listReportTimeQuery,
  listTimeEntriesForExportQuery,
} from "#atoms/time-entries.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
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
  useWorkspace,
  useWorkspaceAtom,
  useWorkspaceAtomSuspense,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { sharedFailureMessage } from "#lib/failure-message.ts";
import { startOfDayInZone, weekdayIndex } from "#lib/utils/date-time.ts";
import { appRuntime, track } from "#runtime/runtime.ts";

import { makeReportCatalog } from "./report-catalog.ts";
import { NoReportTimeYet } from "./report-empty-state.tsx";
import { matchesReportFilter, noReportFilter } from "./report-filter.ts";
import { ReportFilters } from "./report-filters.tsx";
import type { ReportGrouping } from "./report-groups.ts";
import {
  getReportWorkspaceMembersQuery,
  reportFilterAtom,
  reportViewAtom,
  shownDayAtom,
} from "./report-state.ts";
import type { ReportPeriod } from "./report-state.ts";
import { ReportSummary } from "./report-summary.tsx";
import { formatTimeEntriesCsv } from "./time-entries-csv.ts";

const periodItems = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] satisfies ReadonlyArray<{ value: ReportPeriod; label: string }>;

const groupingItems = [
  { value: "project", label: "By project" },
  { value: "client", label: "By client" },
  { value: "activity", label: "By activity" },
] satisfies ReadonlyArray<{ value: ReportGrouping; label: string }>;

const workspaceMemberGroupingItem = {
  value: "workspaceMember",
  label: "By member",
} satisfies { value: ReportGrouping; label: string };

const styles = stylex.create({
  navigation: {
    alignItems: "center",
    display: "flex",
  },
  content: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
    paddingBlockStart: $spacing[4],
  },
  title: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
});

export function ReportsPage() {
  const [view, setView] = useAtom(reportViewAtom);
  const { period } = view;
  const [filter, setFilter] = useWorkspaceAtom(reportFilterAtom);
  const { id: workspaceId } = useWorkspace();
  const self = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);
  const [shownDay, setShownDay] = useAtom(shownDayAtom);
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const toastManager = useToastManager();
  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);
  const billing = useWorkspaceAtomSuspense(getViewableBillingQuery);

  const workspaceMembers = useWorkspaceAtomSuspense(
    getReportWorkspaceMembersQuery
  );

  const catalog = makeReportCatalog({
    billing,
    workspaceMembers,
    projects,
    clients,
    activities,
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

  const shownGroupingItems = catalog.seesWhoLogged
    ? [...groupingItems, workspaceMemberGroupingItem]
    : groupingItems;

  // A saved grouping the role no longer offers falls back to the default.
  const grouping = shownGroupingItems.some(
    (item) => item.value === view.grouping
  )
    ? view.grouping
    : "project";

  const periodLabel =
    period === "month"
      ? DateTime.format(start, { month: "long", year: "numeric" })
      : `${DateTime.format(start, { month: "short", day: "numeric" })} – ${DateTime.format(lastDay, { month: "short", day: "numeric", year: "numeric" })}`;

  const range = { start: DateTime.toUtc(start), end: DateTime.toUtc(end) };

  const isShown = matchesReportFilter(filter, {
    selfWorkspaceMemberId: self.id,
    projects,
  });

  const includesToday =
    !DateTime.isLessThan(today, start) && DateTime.isLessThan(today, end);

  const reportResult = useWorkspaceAtomValue((id) =>
    listReportTimeQuery(id, range)
  );

  const handleExport = async () => {
    const exit = await appRuntime.runPromiseExit(
      AtomRegistry.getResult(
        appAtomRegistry,
        listTimeEntriesForExportQuery(workspaceId, range),
        { suspendOnWaiting: true }
      )
    );

    if (Exit.isFailure(exit)) {
      toastManager.add({
        type: "error",
        title: "Couldn't export time entries",
        description: sharedFailureMessage(exit.cause),
      });

      return;
    }

    const timeEntries = exit.value.filter((entry) =>
      isShown({ ...entry, isOwn: entry.workspaceMemberId === self.id })
    );

    const csv = formatTimeEntriesCsv(timeEntries, catalog, zone);

    // The byte order mark makes Excel read the file as UTF-8.
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" })
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = `recount-time-entries-${DateTime.formatIsoDate(start)}-to-${DateTime.formatIsoDate(lastDay)}.csv`;
    link.click();
    track({ name: "report_exported" });
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  };

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Reports" />
          <h1 {...stylex.props(styles.title)}>{periodLabel}</h1>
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
            items={shownGroupingItems}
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
              {shownGroupingItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  <SelectItemText>{item.label}</SelectItemText>
                  <SelectItemIndicator />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="secondary"
            aria-label={
              catalog.seesWhoLogged ? "Export CSV" : "Export my time as CSV"
            }
            disabled={AsyncResult.isInitial(reportResult)}
            onClick={() => {
              void handleExport();
            }}
          >
            <Icons.Download />
          </Button>
        </AppPageHeaderEnd>
      </AppPageHeader>
      <AppPageContent width="wide">
        <div {...stylex.props(styles.content)}>
          <ReportFilters />
          <QueryResult
            result={reportResult}
            failureTitle="Couldn't load the report"
          >
            {({ hasTimeEntries, time }) => {
              const shownTime = time.filter(isShown);

              if (shownTime.length > 0) {
                return (
                  <ReportSummary
                    time={shownTime}
                    grouping={grouping}
                    catalog={catalog}
                  />
                );
              }

              if (!hasTimeEntries) {
                return <NoReportTimeYet />;
              }

              if (time.length > 0) {
                return (
                  <AppEmptyState
                    title="No time matches these filters"
                    actions={
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setFilter(noReportFilter);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                );
              }

              return (
                <AppEmptyState
                  title={`No time logged in ${periodLabel}`}
                  description="Time entries that start in this period appear here."
                  actions={
                    includesToday ? undefined : (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setShownDay(null);
                        }}
                      >
                        {period === "week" ? "This week" : "This month"}
                      </Button>
                    )
                  }
                />
              );
            }}
          </QueryResult>
        </div>
      </AppPageContent>
    </AppPage>
  );
}
