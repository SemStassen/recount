import { TimeEntry } from "@recount/domain/time-entry";
import { ActivityId, ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const timeEntriesReactivityKeys = workspaceReactivityKeys("timeEntries");

export const listTimeEntriesQuery = workspaceQuery("v1/time-entry/list", {
  schema: Schema.Array(TimeEntry),
  reactivityKeys: timeEntriesReactivityKeys,
});

const ReportTime = Schema.Struct({
  workspaceMemberId: Schema.NullOr(WorkspaceMemberId),
  isOwn: Schema.Boolean,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  entryDuration: Schema.Duration,
  entryCount: Schema.Int,
});

export const listReportTimeQuery = workspaceQuery(
  "v1/time-entry/list-report-time",
  {
    schema: Schema.Struct({
      hasTimeEntries: Schema.Boolean,
      time: Schema.Array(ReportTime),
    }),
    reactivityKeys: timeEntriesReactivityKeys,
  }
);

export const listTimeEntriesForExportQuery = workspaceQuery(
  "v1/time-entry/list-for-export",
  {
    schema: Schema.Array(TimeEntry),
    reactivityKeys: timeEntriesReactivityKeys,
  }
);
