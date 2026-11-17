import type { Period, ProjectId, TimeEntryId } from "@recount/kernel";
import { Duration } from "effect";

/** An unsaved card in the calendar: the editor's open draft or a gesture's temporary preview. */
export interface TimeEntryPreview {
  readonly id: TimeEntryId;
  readonly period: Period;
  readonly projectId: ProjectId | null;
}

export const timeEntryStep = Duration.minutes(15);
