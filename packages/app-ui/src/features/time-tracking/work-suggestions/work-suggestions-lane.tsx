import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { HexColor } from "@recount/kernel";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { AsyncResult } from "effect/reactivity";
import { use, useEffect, useEffectEvent } from "react";

import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { CalendarEntry } from "../calendar/calendar-entry.tsx";
import { calendarScaleAtom } from "../calendar/calendar-state.ts";
import { focusCalendarItemAfter } from "../calendar/interaction/calendar-dom.ts";
import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { useWorkSuggestionReview } from "./use-work-suggestion-review.ts";
import { useWorkSuggestionDay } from "./use-work-suggestions.ts";
import { workSuggestionDayAtom } from "./work-suggestions-state.ts";

/** Pending suggestions only: accepted ones are Time Entries now, dismissed ones are done. */
export function WorkSuggestionsLane({
  editor,
}: {
  readonly editor: TimeEntryEditor;
}) {
  const review = useWorkSuggestionReview(editor);
  const { host, key, focusedDay, dayResult } = useWorkSuggestionDay();
  const registry = use(RegistryContext);
  const { zone } = focusedDay;
  const day = AsyncResult.getOrElse(dayResult, () => null);
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const scale = useAtomValue(calendarScaleAtom(focusedDay));

  const pending =
    day?.suggestions.filter(({ status }) => status.kind === "pending") ?? [];

  const hasPending = pending.length > 0;

  // Background runs store days on their own; the shown day re-reads after any of them.
  useEffect(
    () =>
      host.onDayChanged(() => {
        registry.refresh(
          workSuggestionDayAtom(host, {
            workspaceId: key.workspaceId,
            start: key.start,
            end: key.end,
          })
        );
      }),
    [host, registry, key.workspaceId, key.start, key.end]
  );

  const logOpened = useEffectEvent((workspaceId: string, start: number) => {
    if (day?.workspaceId === workspaceId && day.start === start) {
      void review.opened(day);
    }
  });

  // A sitting starts when a day with something to review is shown, not on every stored update.
  useEffect(() => {
    if (hasPending) {
      logOpened(key.workspaceId, key.start);
    }
  }, [key.workspaceId, key.start, hasPending]);

  const projectsById = new Map(
    projects.map((project) => [project.id, project])
  );

  const entries = pending.map((suggestion) => ({
    id: suggestion.id,
    suggestion,
    startedAt: DateTime.makeUnsafe(suggestion.start),
    stoppedAt: DateTime.makeUnsafe(suggestion.end),
    project:
      suggestion.projectId === null
        ? null
        : (projectsById.get(suggestion.projectId) ?? deletedProject),
  }));

  const layoutPiecesByEntryId = scale.layout(entries);

  return (
    <div {...stylex.props(styles.root)}>
      <div className="ph-no-capture" aria-label="Suggested time entries">
        {day !== null &&
          entries.map((entry) => {
            const layoutPieces = layoutPiecesByEntryId.get(entry.id);
            const { suggestion } = entry;

            if (!layoutPieces) {
              return null;
            }

            return (
              <CalendarEntry
                key={entry.id}
                variant="suggested"
                entry={entry}
                layoutPieces={layoutPieces}
                zone={zone}
                disabled={review.isWriting}
                onClick={() => {
                  review.edit(day, suggestion, zone);
                }}
                keyShortcuts="Enter E S M Backspace"
                onKeyDown={(event) => {
                  // A held key repeats onto the next focused suggestion.
                  if (
                    event.repeat ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.altKey
                  ) {
                    return;
                  }

                  const target = event.currentTarget;

                  const leave = async (step: Promise<void>) => {
                    await step;
                    focusCalendarItemAfter(target, suggestion.start);
                  };

                  switch (event.key) {
                    case "Enter": {
                      event.preventDefault();
                      void leave(review.accept(day, suggestion, zone));
                      break;
                    }

                    case "e": {
                      event.preventDefault();
                      review.edit(day, suggestion, zone);
                      break;
                    }

                    case "s": {
                      event.preventDefault();
                      void review.split(day, suggestion, zone);
                      break;
                    }

                    case "m": {
                      event.preventDefault();
                      void review.merge(day, suggestion);
                      break;
                    }

                    case "Backspace":
                    case "Delete": {
                      event.preventDefault();
                      void leave(review.dismiss(day, suggestion));
                      break;
                    }

                    default:
                  }
                }}
              />
            );
          })}
      </div>
    </div>
  );
}

/** Marks a suggestion whose Project was deleted after it was generated; accepting asks for another. */
const deletedProject = {
  name: "Deleted project",
  color: HexColor.make("#ff0000"),
};

const styles = stylex.create({
  root: {
    flex: 1,
    position: "relative",
    minWidth: 0,
  },
});
