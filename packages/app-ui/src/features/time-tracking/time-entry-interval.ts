import type { ProjectId, TimeEntryId } from "@recount/kernel";
import { Duration } from "effect";
import type { DateTime } from "effect";

/** A UTC start/stop pair, shared by calendar gestures and the time entry editor. */
export interface TimeEntryInterval {
  readonly startedAt: DateTime.Utc;
  readonly stoppedAt: DateTime.Utc;
}

/** An unsaved card in the calendar: the editor's open draft or a gesture's temporary preview. */
export interface TimeEntryPreview extends TimeEntryInterval {
  readonly id: TimeEntryId;
  readonly projectId: ProjectId | null;
}

/** The step that time entry starts and stops snap to, in the calendar and the editor. */
export const timeEntryStep = Duration.minutes(15);
