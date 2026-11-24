import { useAtomSet } from "@effect/atom-react";
import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import { useNavigate } from "@tanstack/react-router";
import { Effect, Exit } from "effect";
import { useEffect, useEffectEvent } from "react";

import { calendarDayCountAtom } from "#atoms/device-settings.ts";
import { useAppHost } from "#host/app-host.tsx";
import { startOfDayInZone } from "#lib/date-time.ts";

import { calendarSelectionAtom } from "../calendar-state.ts";

export function useRequestedReviewDay(
  workspaces: ReadonlyArray<WorkspaceView>
) {
  const { dailyReview } = useAppHost();
  const setSelection = useAtomSet(calendarSelectionAtom);
  const setDayCount = useAtomSet(calendarDayCountAtom);
  const navigate = useNavigate();

  const openRequestedDay = useEffectEvent(async () => {
    if (dailyReview.kind === "unsupported") {
      return;
    }

    const exit = await Effect.runPromiseExit(
      dailyReview.operations.takeRequestedReviewDay
    );

    const day = Exit.isSuccess(exit) ? exit.value : null;
    const workspace = workspaces.find(({ id }) => id === day?.workspaceId);

    if (day === null || workspace === undefined) {
      return;
    }

    setSelection((current) => ({
      focusedDay: startOfDayInZone(day.range.start, current.focusedDay.zone),
    }));
    // Only the single-day calendar has the suggestions lane.
    setDayCount(1);

    void navigate({
      to: "/$workspaceSlug",
      params: { workspaceSlug: workspace.slug },
    });
  });

  useEffect(() => {
    void openRequestedDay();

    return dailyReview.kind === "supported"
      ? dailyReview.operations.onReviewDayRequested(() => {
          void openRequestedDay();
        })
      : undefined;
  }, [dailyReview]);
}
