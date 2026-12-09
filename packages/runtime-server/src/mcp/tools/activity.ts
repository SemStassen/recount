import {
  Activity,
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "@recount/domain/activity";
import { ActivityId } from "@recount/kernel";
import { Effect, Schema } from "effect";
import { Tool } from "effect/ai";

import { ActivityQueries } from "#capabilities/activity";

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

export const activityTools = {
  list_activities: makeMcpToolDefinition({
    name: "list_activities",
    title: "List Activities",
    description: "List all Activities in the Workspace.",
    permissions: ["activity:read"],
    annotations: readAnnotations,
    parameters: Tool.EmptyParams,
    success: Schema.Struct({ activities: Schema.Array(Activity) }),
    run: Effect.fnUntraced(function* () {
      const activityQueries = yield* ActivityQueries;
      const activities = yield* activityQueries.list;

      return { activities };
    }),
  }),

  get_activity: makeMcpToolDefinition({
    name: "get_activity",
    title: "Get Activity",
    description: "Get a single Activity by its activityId.",
    permissions: ["activity:read"],
    annotations: readAnnotations,
    parameters: Schema.Struct({ activityId: ActivityId }),
    success: Activity,
    run: Effect.fnUntraced(function* ({ activityId }) {
      const activityQueries = yield* ActivityQueries;

      return yield* activityQueries.getById(activityId);
    }),
  }),

  create_activity: makeMcpToolDefinition({
    name: "create_activity",
    title: "Create Activity",
    description: "Create a new Activity in the Workspace (Admin or Owner).",
    permissions: CreateActivityCommand.access.permissions,
    annotations: createAnnotations,
    parameters: Schema.Struct({
      name: CreateActivityCommand.fields.name,
      idempotencyKey: IdempotencyKeyParameter,
    }),
    success: CreateActivityCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* CreateActivityCommand.makeEffect({
        name: params.name,
      }).pipe(Effect.orDie);

      return yield* dispatchSyncCommand(
        CreateActivityCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_activity: makeMcpToolDefinitionFromCommand(UpdateActivityCommand, {
    name: "update_activity",
    title: "Update Activity",
    description: "Update fields on an existing Activity (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  archive_activity: makeMcpToolDefinition({
    name: "archive_activity",
    title: "Archive Activity",
    description:
      "Archive an Activity so no new Time Entries can use it (Admin or Owner).",
    permissions: ArchiveActivityCommand.access.permissions,
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      activityId: ArchiveActivityCommand.fields.activityId,
      idempotencyKey: IdempotencyKeyParameter,
    }),
    success: ArchiveActivityCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* ArchiveActivityCommand.makeEffect({
        activityId: params.activityId,
      }).pipe(Effect.orDie);

      return yield* dispatchSyncCommand(
        ArchiveActivityCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  unarchive_activity: makeMcpToolDefinitionFromCommand(
    UnarchiveActivityCommand,
    {
      name: "unarchive_activity",
      title: "Unarchive Activity",
      description: "Unarchive a previously archived Activity (Admin or Owner).",
      annotations: updateAnnotations,
    }
  ),

  delete_activity: makeMcpToolDefinitionFromCommand(DeleteActivityCommand, {
    name: "delete_activity",
    title: "Delete Activity",
    description:
      "Permanently delete an Activity that has no Time Entries (Admin or Owner).",
    annotations: destructiveAnnotations,
    mapSuccess: deletedSuccess,
  }),
} as const;
