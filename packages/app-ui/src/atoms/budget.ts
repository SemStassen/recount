import { calendarMonthInZone } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Array, Effect, Option } from "effect";
import type { DateTime } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "./billing.ts";
import { nowUtcMinuteAtom } from "./clock.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./rpc.ts";
import { listWorkspacesQuery } from "./workspace.ts";

const listProjectBurnsQuery = workspaceQuery("budget/list-project-burns", {
  reactivityKeys: workspaceReactivityKeys(
    "billing",
    "projects",
    "spends",
    "timeEntries"
  ),
});

const listCurrentProjectBurnsQuery = Atom.family(
  ({
    workspaceId,
    timeZone,
  }: {
    readonly workspaceId: WorkspaceId;
    readonly timeZone: DateTime.TimeZone;
  }) =>
    listProjectBurnsQuery(workspaceId).pipe(
      Atom.makeRefreshOnSignal(
        Atom.make((get) => calendarMonthInZone(get(nowUtcMinuteAtom), timeZone))
      )
    )
);

export const listViewableProjectBurnsQuery = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make(
      Effect.fnUntraced(function* (get) {
        const billing = yield* get.result(getViewableBillingQuery(workspaceId));

        if (Option.isNone(billing)) {
          return Option.none();
        }

        const workspaces = yield* get.result(listWorkspacesQuery);

        const workspace = Array.findFirst(
          workspaces,
          ({ id }) => id === workspaceId
        ).pipe(Option.getOrThrow);

        const projectBurns = yield* get.result(
          listCurrentProjectBurnsQuery({
            workspaceId,
            timeZone: workspace.timeZone,
          })
        );

        return Option.some(
          new Map(
            projectBurns.map((projectBurn) => [
              projectBurn.projectId,
              projectBurn,
            ])
          )
        );
      })
    )
);
