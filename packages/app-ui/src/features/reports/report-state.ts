import { hasPermission } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option, Schema } from "effect";
import type { DateTime } from "effect";
import { Atom } from "effect/reactivity";

import {
  getSelfWorkspaceMemberQuery,
  listWorkspaceMembersQuery,
} from "#atoms/workspace-members.ts";
import type { WorkspaceMemberView } from "#atoms/workspace-members.ts";
import { localStorageAtomRuntime } from "#runtime/local-storage.ts";

import { noReportFilter } from "./report-filter.ts";
import { ReportGrouping } from "./report-groups.ts";

export const ReportPeriod = Schema.Literals(["week", "month"]);

export type ReportPeriod = typeof ReportPeriod.Type;

const ReportView = Schema.Struct({
  period: ReportPeriod.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("month" as const))
  ),
  grouping: ReportGrouping.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("project" as const))
  ),
});

export const reportViewAtom = Atom.kvs({
  runtime: localStorageAtomRuntime,
  key: "recount.reports",
  schema: ReportView,
  defaultValue: () => Schema.decodeSync(ReportView)({}),
  mode: "sync",
}).pipe(Atom.keepAlive);

// Kept for the session, so leaving Reports and coming back shows the same period.
export const shownDayAtom = Atom.make<DateTime.Zoned | null>(null).pipe(
  Atom.keepAlive
);

/** None when the viewer may not see who logged time. */
export const getReportWorkspaceMembersQuery = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make(
      Effect.fnUntraced(function* (get) {
        const { role } = yield* get.result(
          getSelfWorkspaceMemberQuery(workspaceId)
        );

        if (!hasPermission(role, "manageTimeEntries")) {
          return Option.none<ReadonlyArray<WorkspaceMemberView>>();
        }

        const workspaceMembers = yield* get.result(
          listWorkspaceMembersQuery(workspaceId)
        );

        return Option.some(workspaceMembers);
      })
    )
);

// Kept for the session only: a filter forgotten across reloads would quietly change the totals.
export const reportFilterAtom = Atom.family((_workspaceId: WorkspaceId) =>
  Atom.make(noReportFilter).pipe(Atom.keepAlive)
);
