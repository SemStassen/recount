import type { ReviewSession } from "@recount/app-ui/host";
import type { WorkspaceId } from "@recount/kernel";

import type { WorkSuggestionTimeline } from "../work-suggestions/work-suggestion-timeline.ts";

const SESSION_LIMIT = 10;

/**
 * Sittings read back from each Workspace's review log. Opening a day's review starts a sitting,
 * and it ends at its last step on that day; a sitting with no steps is not one. Steps on a day
 * not opened (such as accepting from another view) start their own sitting.
 */
export function reviewSessions(
  logs: ReadonlyArray<{
    readonly workspaceId: WorkspaceId;
    readonly reviewLog: WorkSuggestionTimeline["reviewLog"];
  }>
): Array<ReviewSession> {
  const sessions: Array<ReviewSession> = [];

  for (const { workspaceId, reviewLog } of logs) {
    let current: ReviewSession | null = null;
    let opened: { readonly at: number; readonly start: number } | null = null;

    for (const { at, day, review } of reviewLog) {
      if (review.kind === "opened") {
        if (current) {
          sessions.push(current);
        }

        current = null;
        opened = { at, start: day.start };
        continue;
      }

      if (current && current.day.start !== day.start) {
        sessions.push(current);
        current = null;
      }

      current ??= {
        day: { workspaceId, ...day },
        startedAt: opened?.start === day.start ? opened.at : at,
        endedAt: at,
        accepted: 0,
        acceptedWithEdits: 0,
        dismissed: 0,
      };

      current = {
        ...current,
        endedAt: at,
        accepted:
          current.accepted +
          (review.kind === "accepted" && !review.edited ? 1 : 0),
        acceptedWithEdits:
          current.acceptedWithEdits +
          (review.kind === "accepted" && review.edited ? 1 : 0),
        dismissed: current.dismissed + (review.kind === "dismissed" ? 1 : 0),
      };
    }

    if (current) {
      sessions.push(current);
    }
  }

  return sessions
    .toSorted((a, b) => b.endedAt - a.endedAt)
    .slice(0, SESSION_LIMIT);
}
