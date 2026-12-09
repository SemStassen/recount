import { calendarMonthInZone } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Effect, Option } from "effect";
import type { DateTime } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "./billing.ts";
import { nowUtcMinuteAtom } from "./clock.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./rpc.ts";
import { getWorkspaceQuery } from "./workspace.ts";

const listProjectBurnsQuery = Atom.family(
  ({
    workspaceId,
    timeZone,
  }: {
    readonly workspaceId: WorkspaceId;
    readonly timeZone: DateTime.TimeZone;
  }) =>
    workspaceQuery("budget/list-project-burns", {
      reactivityKeys: workspaceReactivityKeys(
        "billing",
        "projects",
        "spends",
        "timeEntries"
      ),
    })(workspaceId).pipe(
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

        const workspace = yield* get.result(getWorkspaceQuery(workspaceId));

        const projectBurns = yield* get.result(
          listProjectBurnsQuery({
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
