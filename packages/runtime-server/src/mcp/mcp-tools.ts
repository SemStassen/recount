import { Activity } from "@recount/domain/activity";
import { ProjectBurn } from "@recount/domain/budget";
import { Client } from "@recount/domain/client";
import { SpendAllocation } from "@recount/domain/spend";
import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  TimeEntry,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import {
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
} from "@recount/domain/workspace-member";
import {
  AuthorizationError,
  EmailAddress,
  actorHasPermission,
  generateUuid,
  IdempotencyKey,
  TimeRange,
  WorkspaceActor,
} from "@recount/kernel";
import type { OauthScope, WorkspacePermission } from "@recount/kernel";
import { ProjectView } from "@recount/protocol/rpc/project";
import { Array, Effect, Layer, Option, Schema, Struct } from "effect";
import { McpServer, Tool, Toolkit } from "effect/ai";

import { ActivityQueries } from "#capabilities/activity";
import { BudgetQueries } from "#capabilities/budget";
import { ClientQueries } from "#capabilities/client";
import { ProjectQueries } from "#capabilities/project";
import { SpendQueries } from "#capabilities/spend";
import { TimeEntryQueries } from "#capabilities/time-entry";
import { WorkspaceMemberQueries } from "#capabilities/workspace-member";
import { WorkspaceCommandDispatcher } from "#command";
import { withWorkspaceExecution } from "#execution";
import type { WorkspaceExecutionDependencies } from "#execution";

const WorkspaceMemberListItem = Schema.Union([
  Schema.Struct({
    ...ActiveWorkspaceMember.fields,
    createdAt: Schema.DateTimeUtc,
  }),
  Schema.Struct({
    ...InactiveWorkspaceMember.fields,
    emails: Schema.Array(EmailAddress),
    createdAt: Schema.DateTimeUtc,
  }),
]);

const ListProjectsTool = Tool.make("list_projects", {
  description: "List Projects in the authorized Workspace.",
  success: Schema.Array(ProjectView),
  failure: AuthorizationError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ListClientsTool = Tool.make("list_clients", {
  description: "List Clients in the authorized Workspace.",
  success: Schema.Array(Client),
  failure: AuthorizationError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ListActivitiesTool = Tool.make("list_activities", {
  description: "List Activities in the authorized Workspace.",
  success: Schema.Array(Activity),
  failure: AuthorizationError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ListWorkspaceMembersTool = Tool.make("list_workspace_members", {
  description: "List Workspace Members in the authorized Workspace.",
  success: Schema.Array(WorkspaceMemberListItem),
  failure: AuthorizationError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ListTimeEntriesTool = Tool.make("list_time_entries", {
  description:
    "List your Time Entries overlapping a UTC time range (start, end).",
  parameters: TimeRange,
  success: Schema.Array(TimeEntry),
  failure: AuthorizationError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const CreateTimeEntryTool = Tool.make("create_time_entry", {
  description: "Create a Time Entry in the authorized Workspace.",
  parameters: Schema.Struct({
    ...Struct.omit(CreateTimeEntryCommand.fields, ["_tag", "timeEntryId"]),
    workspaceMemberId: Schema.optionalKey(
      CreateTimeEntryCommand.fields.workspaceMemberId
    ),
    projectId: Schema.optionalKey(CreateTimeEntryCommand.fields.projectId),
    activityId: Schema.optionalKey(CreateTimeEntryCommand.fields.activityId),
    notes: Schema.optionalKey(CreateTimeEntryCommand.fields.notes),
  }),
  success: CreateTimeEntryCommand.success,
  failure: CreateTimeEntryCommand.error,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Destructive, false)
  .annotate(Tool.OpenWorld, false);

const UpdateTimeEntryTool = Tool.make("update_time_entry", {
  description: "Update a Time Entry in the authorized Workspace.",
  parameters: Schema.Struct(
    Struct.omit(UpdateTimeEntryCommand.fields, ["_tag"])
  ),
  success: UpdateTimeEntryCommand.success,
  failure: UpdateTimeEntryCommand.error,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false);

const DeleteTimeEntryTool = Tool.make("delete_time_entry", {
  description: "Delete a Time Entry in the authorized Workspace.",
  parameters: Schema.Struct(
    Struct.omit(DeleteTimeEntryCommand.fields, ["_tag"])
  ),
  success: DeleteTimeEntryCommand.success,
  failure: DeleteTimeEntryCommand.error,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Destructive, true)
  .annotate(Tool.OpenWorld, false);

const ListSpendsTool = Tool.make("list_spends", {
  description: "List Spend records in the authorized Workspace.",
  success: Schema.Array(SpendAllocation),
  failure: AuthorizationError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ListProjectBurnsTool = Tool.make("list_project_burns", {
  description:
    "List Project Budget burn summaries in the authorized Workspace.",
  success: Schema.Array(ProjectBurn),
  failure: AuthorizationError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const RecountMcpToolkit = Toolkit.make(
  ListProjectsTool,
  ListClientsTool,
  ListActivitiesTool,
  ListWorkspaceMembersTool,
  ListTimeEntriesTool,
  CreateTimeEntryTool,
  UpdateTimeEntryTool,
  DeleteTimeEntryTool,
  ListSpendsTool,
  ListProjectBurnsTool
);

type RecountMcpToolName = keyof typeof RecountMcpToolkit.tools;

export const mcpToolRequirements: Readonly<
  Record<
    RecountMcpToolName,
    {
      readonly oauthScope: OauthScope;
      readonly permissions: ReadonlyArray<WorkspacePermission>;
    }
  >
> = {
  list_projects: { oauthScope: "read", permissions: ["project:read"] },
  list_clients: { oauthScope: "read", permissions: ["client:read"] },
  list_activities: { oauthScope: "read", permissions: ["activity:read"] },
  list_workspace_members: {
    oauthScope: "read",
    permissions: ["workspace-member:read"],
  },
  list_time_entries: {
    oauthScope: "read",
    permissions: ["time-entry:read-own"],
  },
  create_time_entry: {
    oauthScope: "write",
    permissions: CreateTimeEntryCommand.access.permissions,
  },
  update_time_entry: {
    oauthScope: "write",
    permissions: UpdateTimeEntryCommand.access.permissions,
  },
  delete_time_entry: {
    oauthScope: "write",
    permissions: DeleteTimeEntryCommand.access.permissions,
  },
  list_spends: {
    oauthScope: "read",
    permissions: ["spend:read", "billing:read"],
  },
  list_project_burns: {
    oauthScope: "read",
    permissions: ["budget:read", "billing:read", "spend:read"],
  },
};

const dispatchSingleSyncCommand = Effect.fnUntraced(function* <
  Rejection,
  Success extends Schema.Top & { readonly DecodingServices: never },
>(
  commandDefinition: {
    readonly rejection: Schema.Codec<Rejection, unknown>;
    readonly success: Success;
  },
  command:
    | CreateTimeEntryCommand
    | UpdateTimeEntryCommand
    | DeleteTimeEntryCommand
) {
  const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;
  const isRejection = Schema.is(commandDefinition.rejection);

  const results = yield* workspaceCommandDispatcher
    .dispatchSyncGroup({
      idempotencyKey: IdempotencyKey.make(generateUuid()),
      commands: [command],
    })
    .pipe(
      Effect.catchTag("command/GroupNotAppliedError", (grouped) =>
        isRejection(grouped.error)
          ? Effect.fail(grouped.error)
          : Effect.die(grouped.error)
      )
    );

  const first = yield* Array.head(results).pipe(
    Option.match({
      onNone: () =>
        Effect.die(new Error("Expected a result for dispatched command")),
      onSome: Effect.succeed,
    })
  );

  return yield* Schema.decodeEffect(
    Schema.toCodecJson(commandDefinition.success)
  )(first.result).pipe(Effect.orDie);
});

const mcpToolHandlersLayer = RecountMcpToolkit.toLayer(
  Effect.gen(function* () {
    const executionServices =
      yield* Effect.context<WorkspaceExecutionDependencies>();

    const runTool = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      effect.pipe(withWorkspaceExecution, Effect.provide(executionServices));

    return {
      list_projects: () =>
        runTool(Effect.flatMap(ProjectQueries, (queries) => queries.list)),

      list_clients: () =>
        runTool(Effect.flatMap(ClientQueries, (queries) => queries.list)),

      list_activities: () =>
        runTool(Effect.flatMap(ActivityQueries, (queries) => queries.list)),

      list_workspace_members: () =>
        runTool(
          Effect.flatMap(WorkspaceMemberQueries, (queries) => queries.list)
        ),

      list_time_entries: (range) =>
        runTool(
          Effect.flatMap(TimeEntryQueries, (queries) => queries.list(range))
        ),

      create_time_entry: (input) =>
        runTool(
          Effect.flatMap(WorkspaceActor, ({ workspaceMemberId }) =>
            dispatchSingleSyncCommand(
              CreateTimeEntryCommand,
              CreateTimeEntryCommand.make({
                ...input,
                workspaceMemberId: input.workspaceMemberId ?? workspaceMemberId,
              })
            )
          )
        ),

      update_time_entry: (input) =>
        runTool(
          dispatchSingleSyncCommand(
            UpdateTimeEntryCommand,
            UpdateTimeEntryCommand.make(input)
          )
        ),

      delete_time_entry: (input) =>
        runTool(
          dispatchSingleSyncCommand(
            DeleteTimeEntryCommand,
            DeleteTimeEntryCommand.make(input)
          )
        ),

      list_spends: () =>
        runTool(Effect.flatMap(SpendQueries, (queries) => queries.list)),

      list_project_burns: () =>
        runTool(
          Effect.flatMap(BudgetQueries, (queries) => queries.listProjectBurns)
        ),
    };
  })
);

const toolVisibility = McpServer.visibility(({ target }) =>
  Effect.map(WorkspaceActor, (actor) =>
    Schema.decodeUnknownOption(
      Schema.Literals(Struct.keys(mcpToolRequirements))
    )(target).pipe(
      Option.exists((toolName) =>
        mcpToolRequirements[toolName].permissions.every((permission) =>
          actorHasPermission(actor, permission)
        )
      )
    )
  )
);

export const mcpToolsRegistrationsLayer = McpServer.toolkit(
  RecountMcpToolkit
).pipe(
  Layer.provide(toolVisibility.layer),
  Layer.provide(mcpToolHandlersLayer)
);
