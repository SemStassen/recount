import { useAtomSet } from "@effect/atom-react";
import type { Workspace } from "@recount/domain/workspace";
import { useNavigate } from "@tanstack/react-router";
import { DateTime, Effect, Exit } from "effect";
import { useEffect, useEffectEvent } from "react";

import { useAppHost } from "#host/app-host.tsx";
import { startOfDayInZone } from "#lib/utils/date-time.ts";

import { calendarSelectionAtom } from "../calendar/calendar-state.ts";

/** Opens the day a review notification asked for, at startup or while the window is open. */
export function RequestedReviewDay({
  workspaces,
}: {
  readonly workspaces: ReadonlyArray<Workspace>;
}) {
  const { workSuggestions } = useAppHost();
  const setSelection = useAtomSet(calendarSelectionAtom);
  const navigate = useNavigate();

  const openRequestedDay = useEffectEvent(async () => {
    if (workSuggestions.kind === "unsupported") {
      return;
    }

    const exit = await Effect.runPromiseExit(
      workSuggestions.operations.takeRequestedDay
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
      view: "day",
    }));

    await navigate({
      to: "/$workspaceSlug",
      params: { workspaceSlug: workspace.slug },
    });
  });

  useEffect(() => {
    void openRequestedDay();

    return workSuggestions.kind === "supported"
      ? workSuggestions.operations.onDayRequested(() => {
          void openRequestedDay();
        })
      : undefined;
  }, [workSuggestions]);

  return null;
}
