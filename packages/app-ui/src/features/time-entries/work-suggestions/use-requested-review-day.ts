import { useAtomSet } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import { DateTime, Effect, Exit } from "effect";
import { useEffect, useEffectEvent } from "react";

import { calendarDayCountAtom } from "#atoms/settings.ts";
import type { WorkspaceView } from "#atoms/workspaces.ts";
import { useAppHost } from "#host/app-host.tsx";
import { startOfDayInZone } from "#lib/utils/date-time.ts";

import { calendarSelectionAtom } from "../calendar/calendar-state.ts";

export function useRequestedReviewDay(
  workspaces: ReadonlyArray<WorkspaceView>
) {
  const { workSuggestions } = useAppHost();
  const setSelection = useAtomSet(calendarSelectionAtom);
  const setDayCount = useAtomSet(calendarDayCountAtom);
  const navigate = useNavigate();

  const openRequestedDay = useEffectEvent(async () => {
    if (workSuggestions.kind === "unsupported") {
      return;
    }

    const exit = await Effect.runPromiseExit(
      workSuggestions.operations.takeDayToOpen
    );

    const day = Exit.isSuccess(exit) ? exit.value : null;
    const workspace = workspaces.find(({ id }) => id === day?.workspaceId);

    if (day === null || workspace === undefined) {
      return;
    }

    setSelection((current) => ({
      focusedDay: startOfDayInZone(
        DateTime.makeUnsafe(day.start),
        current.focusedDay.zone
      ),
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

    return workSuggestions.kind === "supported"
      ? workSuggestions.operations.onDayToOpen(() => {
          void openRequestedDay();
        })
      : undefined;
  }, [workSuggestions]);
}
