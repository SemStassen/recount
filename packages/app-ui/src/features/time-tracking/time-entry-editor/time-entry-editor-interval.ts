import type { DateTime } from "effect";

/** The editor's numeric instant encoding; calendar arithmetic keeps UTC values. */
export interface TimeEntryEditorInterval {
  readonly startedAt: number;
  readonly stoppedAt: number;
}

export function encodeTimeEntryInterval(interval: {
  readonly startedAt: DateTime.Utc;
  readonly stoppedAt: DateTime.Utc;
}): TimeEntryEditorInterval {
  return {
    startedAt: interval.startedAt.epochMilliseconds,
    stoppedAt: interval.stoppedAt.epochMilliseconds,
  };
}
