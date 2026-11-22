import { Effect, Schema } from "effect";
import type { DateTime } from "effect";
import { Atom } from "effect/reactivity";

import { localStorageAtomRuntime } from "#runtime/local-storage-atom-runtime.ts";

import { ReportGrouping } from "./report-groups.ts";

export const ReportPeriod = Schema.Literals(["week", "month"]);

export type ReportPeriod = typeof ReportPeriod.Type;

const ReportView = Schema.Struct({
  period: ReportPeriod.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("week" as const))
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
