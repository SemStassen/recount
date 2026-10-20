import { Command } from "@recount/event-sourcing";
import { AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";

import {
  InvalidTimeEntryIntervalError,
  TimeEntryNotFoundError,
  TimerExpectedError,
} from "../time-tracking-errors.ts";
import { CompletedTimeEntry } from "./completed-time-entry.ts";

export class TimerStopped extends Schema.TaggedClass<TimerStopped>()(
  "TimerStopped",
  { stoppedAt: Schema.DateTimeUtc }
) {}

/** Stops a running Timer, completing its Time Entry. */
export const StopTimer = Command.make("StopTimer", {
  input: Schema.Struct({
    id: CompletedTimeEntry.fields.id,
    stoppedAt: CompletedTimeEntry.fields.stoppedAt,
  }),
  events: [TimerStopped],
  rejects: [
    TimeEntryNotFoundError,
    TimerExpectedError,
    InvalidTimeEntryIntervalError,
    AuthorizationError,
  ],
});
