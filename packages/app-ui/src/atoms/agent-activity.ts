import { SpendId } from "@recount/kernel";
import type { TimeRange, WorkspaceId } from "@recount/kernel";
import { DateTime, Duration, Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import type { AgentActivity } from "#host/agent-activity.ts";
import { startOfDayInZone } from "#lib/date-time.ts";

import { nowUtcMinuteAtom } from "./clock.ts";
import { withRevalidation } from "./with-revalidation.ts";

const idleTtl = Duration.seconds(30);

function parseTimeZoneOrThrow(zoneId: string): DateTime.TimeZone {
  return Option.getOrThrowWith(
    DateTime.zoneFromString(zoneId),
    () => new Error(`Invalid Workspace time zone: ${zoneId}`)
  );
}

export const workspaceTodayAtom = Atom.family((zoneId: string) => {
  const timeZone = parseTimeZoneOrThrow(zoneId);

  return Atom.map(nowUtcMinuteAtom, (now) =>
    DateTime.formatIsoDate(startOfDayInZone(now, timeZone))
  );
});

export const agentActivitySettingsQuery = Atom.family(
  (operations: AgentActivity) =>
    Atom.make(operations.getSettings.pipe(Effect.tapDefect(Effect.logError)))
);

const agentRepositoriesQueries = Atom.family((operations: AgentActivity) =>
  Atom.family((workspaceId: WorkspaceId) =>
    withRevalidation(
      Atom.make(
        operations
          .listRepositories(workspaceId)
          .pipe(Effect.tapDefect(Effect.logError))
      )
    ).pipe(Atom.setIdleTTL(idleTtl))
  )
);

export const agentRepositoriesQuery = (
  operations: AgentActivity,
  workspaceId: WorkspaceId
) => agentRepositoriesQueries(operations)(workspaceId);

interface RangeQueryKey {
  readonly workspaceId: WorkspaceId;
  readonly startMillis: number;
  readonly endMillis: number;
  readonly workspaceTimeZone: string;
  readonly activeSpendIdsKey: string;
}

function parseActiveSpendIds(key: string): ReadonlyArray<SpendId> | null {
  if (key === "null") {
    return null;
  }

  if (key === "") {
    return [];
  }

  return key.split(",").map((id) => SpendId.make(id));
}

const agentActivityRangeQueries = Atom.family((operations: AgentActivity) =>
  Atom.family((key: RangeQueryKey) => {
    const range: TimeRange = {
      start: DateTime.makeUnsafe(key.startMillis),
      end: DateTime.makeUnsafe(key.endMillis),
    };

    const activeSpendIds = parseActiveSpendIds(key.activeSpendIdsKey);
    const workspaceTimeZone = parseTimeZoneOrThrow(key.workspaceTimeZone);

    return withRevalidation(
      Atom.make(
        operations
          .getRangeSummary({
            workspaceId: key.workspaceId,
            range,
            workspaceTimeZone,
            activeSpendIds,
          })
          .pipe(Effect.tapDefect(Effect.logError))
      )
    ).pipe(Atom.setIdleTTL(idleTtl));
  })
);

export function agentActivityRangeQuery(
  operations: AgentActivity,
  {
    workspaceId,
    range,
    workspaceTimeZone,
    activeSpendIds,
  }: {
    readonly workspaceId: WorkspaceId;
    readonly range: TimeRange;
    readonly workspaceTimeZone: DateTime.TimeZone;
    readonly activeSpendIds: ReadonlyArray<SpendId> | null;
  }
) {
  const activeSpendIdsKey =
    activeSpendIds === null ? "null" : [...activeSpendIds].toSorted().join(",");

  return agentActivityRangeQueries(operations)({
    workspaceId,
    startMillis: range.start.epochMilliseconds,
    endMillis: range.end.epochMilliseconds,
    workspaceTimeZone: DateTime.zoneToString(workspaceTimeZone),
    activeSpendIdsKey,
  });
}
