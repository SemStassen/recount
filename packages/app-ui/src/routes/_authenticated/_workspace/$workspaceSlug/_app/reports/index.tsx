import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";

import {
  ReportDate,
  ReportGrouping,
  ReportPeriod,
} from "#features/reports/report-period.ts";
import { ReportsPage } from "#features/reports/reports-page.tsx";

const defaultSearch = {
  period: "week",
  grouping: "project",
} satisfies { period: ReportPeriod; grouping: ReportGrouping };

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/reports/"
)({
  // The report's period and grouping live in the URL, so reloads and links keep them.
  validateSearch: (
    search: {
      period?: unknown;
      date?: unknown;
      grouping?: unknown;
    } & SearchSchemaInput
  ) => ({
    period: Schema.decodeUnknownOption(ReportPeriod)(search.period).pipe(
      Option.getOrElse(() => defaultSearch.period)
    ),
    date: Schema.decodeUnknownOption(ReportDate)(search.date).pipe(
      Option.getOrUndefined
    ),
    grouping: Schema.decodeUnknownOption(ReportGrouping)(search.grouping).pipe(
      Option.getOrElse(() => defaultSearch.grouping)
    ),
  }),
  search: {
    middlewares: [stripSearchParams(defaultSearch)],
  },
  component: ReportsPage,
});
