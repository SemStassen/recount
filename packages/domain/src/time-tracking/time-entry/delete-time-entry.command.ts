import { Command } from "@recount/event-sourcing";
import { AuthorizationError, TimeEntryId } from "@recount/kernel";
import { Schema } from "effect";

import { TimeEntryNotFoundError } from "../time-tracking-errors.ts";

export class TimeEntryDeleted extends Schema.TaggedClass<TimeEntryDeleted>()(
  "TimeEntryDeleted",
  {}
) {}

/** Deletes a Timer or a completed Time Entry. */
export const DeleteTimeEntry = Command.make("DeleteTimeEntry", {
  input: Schema.Struct({ id: TimeEntryId }),
  events: [TimeEntryDeleted],
  rejects: [TimeEntryNotFoundError, AuthorizationError],
});
