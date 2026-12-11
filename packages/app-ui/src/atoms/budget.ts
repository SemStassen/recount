import type { WorkspaceId } from "@recount/kernel";
import * as CalendarMonth from "@recount/kernel/calendar-month";
import { Effect, Option } from "effect";
import type { DateTime } from "effect";
import { Atom } from "effect/reactivity";

import { getViewableBillingQuery } from "./billing.ts";
import { nowUtcMinuteAtom } from "./clock.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./rpc.ts";
import { getWorkspaceQuery } from "./workspace.ts";

const listProjectBurnsQuery = Atom.family((workspaceId: WorkspaceId) => {
  const query = workspaceQuery("budget/list-project-burns", {
    reactivityKeys: workspaceReactivityKeys(
      "billing",
      "projects",
      "spends",
      "timeEntries"
    ),
  })(workspaceId);

  const queryInTimeZone = Atom.family((timeZone: DateTime.TimeZone) =>
    query.pipe(
      Atom.makeRefreshOnSignal(
        Atom.make((get) =>
          CalendarMonth.inZone(get(nowUtcMinuteAtom), timeZone)
        )
      )
    )
  );

  return Atom.make(
    Effect.fnUntraced(function* (get) {
      const workspace = yield* get.result(getWorkspaceQuery(workspaceId));

      return yield* get.result(queryInTimeZone(workspace.timeZone));
    })
  );
});

export const listViewableProjectBurnsQuery = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make(
      Effect.fnUntraced(function* (get) {
        const billing = yield* get.result(getViewableBillingQuery(workspaceId));

        if (Option.isNone(billing)) {
          return Option.none();
        }

        const projectBurns = yield* get.result(
          listProjectBurnsQuery(workspaceId)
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
