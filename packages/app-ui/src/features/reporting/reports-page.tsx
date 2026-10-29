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
import { $fontSize, $fontWeight } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Effect, Option, Schema } from "effect";
import { Atom, AsyncResult } from "effect/reactivity";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { getBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import {
  listTimeEntriesQuery,
  listTimeEntryTotalsQuery,
} from "#atoms/time-tracking.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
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
import { sharedFailureMessage } from "#lib/failure-message.ts";
import { startOfDayInZone, weekdayIndex } from "#lib/utils/date-time.ts";
import { localStorageAtomRuntime } from "#runtime/local-storage.ts";
import { track } from "#runtime/runtime.ts";

import { makeReportCatalog } from "./report-catalog.ts";
import { ReportGrouping } from "./report-groups.ts";
import { ReportSummary } from "./report-summary.tsx";
import { formatTimeEntriesCsv } from "./time-entries-csv.ts";

const ReportPeriod = Schema.Literals(["week", "month"]);

type ReportPeriod = typeof ReportPeriod.Type;

const ReportView = Schema.Struct({
  period: ReportPeriod.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("week" as const))
  ),
  grouping: ReportGrouping.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("project" as const))
  ),
});

const reportViewAtom = Atom.kvs({
  runtime: localStorageAtomRuntime,
  key: "recount.reports",
  schema: ReportView,
  defaultValue: () => Schema.decodeSync(ReportView)({}),
  mode: "sync",
}).pipe(Atom.keepAlive);

// Kept for the session, so leaving Reports and coming back shows the same period.
const shownDayAtom = Atom.make<DateTime.Zoned | null>(null).pipe(
  Atom.keepAlive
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
  const [view, setView] = useAtom(reportViewAtom);
  const { period, grouping } = view;
  const [shownDay, setShownDay] = useAtom(shownDayAtom);
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const toastManager = useToastManager();
  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);
  const billing = useWorkspaceAtomSuspense(getBillingQuery);
  const self = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);

  const catalog = makeReportCatalog({
    billing,
    workspaceMemberId: self.id,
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

  const includesToday =
    !DateTime.isLessThan(today, start) && DateTime.isLessThan(today, end);

  const totalsResult = useWorkspaceAtomValue((workspaceId) =>
    listTimeEntryTotalsQuery(workspaceId, {
      start: DateTime.toUtc(start),
      end: DateTime.toUtc(end),
    })
  );

  const timeEntriesResult = useWorkspaceAtomValue(listTimeEntriesQuery);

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
      timeEntries.value.filter(
        (entry) =>
          !DateTime.isLessThan(entry.startedAt, start) &&
          DateTime.isLessThan(entry.startedAt, end)
      ),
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
