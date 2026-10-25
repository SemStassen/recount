import type { ProjectId, TimeEntryId } from "@recount/kernel";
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

const QUARTER_HOUR_MILLIS = 15 * 60_000;

/**
 * Where a keyboard split cuts an interval: its middle, on a quarter hour when one falls inside
 * (every zone offset is a whole number of quarter hours), else on a minute. Null when the
 * interval is too short to split.
 */
export function splitInstant(startMillis: number, endMillis: number) {
  const middle = (startMillis + endMillis) / 2;

  for (const step of [QUARTER_HOUR_MILLIS, 60_000]) {
    const snapped = Math.round(middle / step) * step;

    if (snapped > startMillis && snapped < endMillis) {
      return snapped;
    }
  }

  return null;
}
