import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  TimeEntry,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import { WorkspaceActor } from "@recount/kernel";
import * as TimeRange from "@recount/kernel/time-range";
import { Effect, Schema, Struct } from "effect";

import { TimeEntryQueries } from "#capabilities/time-entry";

import {
  dispatchSyncCommand,
  IdempotencyKeyParameter,
} from "../mcp-command-dispatch.ts";
import {
  makeMcpToolDefinition,
  makeMcpToolDefinitionFromCommand,
  readAnnotations,
  createAnnotations,
  updateAnnotations,
  destructiveAnnotations,
  deletedSuccess,
} from "../mcp-tool-definition.ts";

export const timeEntryTools = {
  list_time_entries: makeMcpToolDefinition({
    name: "list_time_entries",
    title: "List Time Entries",
    description:
      "List your Time Entries overlapping the given UTC time range [start, end).",
    permissions: ["time-entry:read-own"],
    annotations: readAnnotations,
    parameters: TimeRange.Schema,
    success: Schema.Struct({ timeEntries: Schema.Array(TimeEntry) }),
    run: Effect.fnUntraced(function* (range) {
      const timeEntryQueries = yield* TimeEntryQueries;
      const timeEntries = yield* timeEntryQueries.list(range);

      return { timeEntries };
    }),
  }),

  create_time_entry: makeMcpToolDefinition({
    name: "create_time_entry",
    title: "Create Time Entry",
    description: "Create a Time Entry for yourself.",
    permissions: CreateTimeEntryCommand.access.permissions,
    annotations: createAnnotations,
    parameters: Schema.Struct({
      interval: CreateTimeEntryCommand.fields.interval,
      projectId: Schema.optionalKey(CreateTimeEntryCommand.fields.projectId),
      activityId: Schema.optionalKey(CreateTimeEntryCommand.fields.activityId),
      notes: Schema.optionalKey(CreateTimeEntryCommand.fields.notes),
      idempotencyKey: IdempotencyKeyParameter,
    }),
    success: CreateTimeEntryCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const workspaceActor = yield* WorkspaceActor;

      const command = yield* CreateTimeEntryCommand.makeEffect({
        ...Struct.omit(params, ["idempotencyKey"]),
        workspaceMemberId: workspaceActor.workspaceMemberId,
      }).pipe(Effect.orDie);

      return yield* dispatchSyncCommand(
        CreateTimeEntryCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_time_entry: makeMcpToolDefinitionFromCommand(UpdateTimeEntryCommand, {
    name: "update_time_entry",
    title: "Update Time Entry",
    description: "Update fields on an existing Time Entry.",
    annotations: updateAnnotations,
  }),

  delete_time_entry: makeMcpToolDefinitionFromCommand(DeleteTimeEntryCommand, {
    name: "delete_time_entry",
    title: "Delete Time Entry",
    description: "Permanently delete a Time Entry.",
    annotations: destructiveAnnotations,
    mapSuccess: deletedSuccess,
  }),
} as const;
