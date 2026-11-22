import { WorkspaceId } from "@recount/kernel";
import type { Effect } from "effect";
import { Schema } from "effect";

import { WorkSuggestionCatalog } from "./work-suggestions.ts";
import type { WorkSuggestionDayRange } from "./work-suggestions.ts";

/**
 * How the daily review runs on this device. Background generation adds finished periods of recorded
 * work to the suggestions of today. On workdays (Monday to Friday), the reminder shows a
 * notification at a local clock time when suggestions wait.
 */
export const DailyReviewSettings = Schema.Struct({
  backgroundGeneration: Schema.Boolean,
  reminder: Schema.Struct({
    enabled: Schema.Boolean,
    minutesAfterMidnight: Schema.Int.check(
      Schema.isBetween({ minimum: 0, maximum: 1439 })
    ),
  }),
});

export type DailyReviewSettings = typeof DailyReviewSettings.Type;

/**
 * The Workspace that is open in the interface, with the catalog that suggestions can name and the
 * calendar time zone. Thus background runs and the reminder use the days that the calendar shows.
 */
export const ActiveWorkspace = Schema.Struct({
  workspaceId: WorkspaceId,
  catalog: WorkSuggestionCatalog,
  calendarZone: Schema.TimeZoneFromString,
});

export type ActiveWorkspace = typeof ActiveWorkspace.Type;

export interface DailyReview {
  readonly getSettings: Effect.Effect<DailyReviewSettings>;
  readonly setSettings: (settings: DailyReviewSettings) => Effect.Effect<void>;
  /** Background generation and the reminder use the Workspace that this sets. */
  readonly setActiveWorkspace: (
    workspace: ActiveWorkspace
  ) => Effect.Effect<void>;
  /** The day that a notification asked to review, one time. Null when no day waits. */
  readonly takeRequestedReviewDay: Effect.Effect<WorkSuggestionDayRange | null>;
  readonly onReviewDayRequested: (listener: () => void) => () => void;
}
