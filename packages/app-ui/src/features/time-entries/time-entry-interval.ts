import type { ProjectId, TimeEntryId } from "@recount/kernel";
import { Duration } from "effect";
import type { DateTime } from "effect";

export interface TimeEntryInterval {
  readonly startedAt: DateTime.Utc;
  readonly stoppedAt: DateTime.Utc;
}

/** An unsaved card in the calendar: the editor's open draft or a gesture's temporary preview. */
export interface TimeEntryPreview extends TimeEntryInterval {
  readonly id: TimeEntryId;
  readonly projectId: ProjectId | null;
}

export const timeEntryStep = Duration.minutes(15);
