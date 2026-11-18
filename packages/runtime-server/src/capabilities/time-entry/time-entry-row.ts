import { TimeEntry } from "@recount/domain/time-entry";
import { ProjectId } from "@recount/kernel";
import { Schema, Struct } from "effect";

export const TimeEntryRow = Schema.Struct({
  ...TimeEntry.fields,
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
});

/** Who tracked how long on which Project: the columns Project Burns and Spend Shares read. */
export const ProjectTimeEntryRow = Schema.Struct({
  ...Struct.pick(TimeEntryRow.fields, [
    "workspaceMemberId",
    "startedAt",
    "stoppedAt",
  ]),
  projectId: ProjectId,
});
