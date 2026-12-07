import { Activity } from "@recount/domain/activity";
import { ProjectBurn } from "@recount/domain/budget";
import { Client } from "@recount/domain/client";
import { SpendAllocation } from "@recount/domain/spend";
import {
  CreateTimeEntryCommand,
  TimeEntry,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import {
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
} from "@recount/domain/workspace-member";
import {
  EmailAddress,
  generateUuid,
  hasPermission,
  IdempotencyKey,
  permissionsOfOauthScopes,
  requiredOauthScope,
  TimeRange,
  WorkspaceActor,
} from "@recount/kernel";
import type { WorkspaceActorShape, WorkspacePermission } from "@recount/kernel";
import { ProjectView } from "@recount/protocol/rpc/project";
import { Array, Effect, Layer, Option, Record, Schema, Struct } from "effect";
import { McpServer, Tool, Toolkit } from "effect/ai";

import type { McpResource } from "#auth";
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

import { McpToolError, toMcpToolError } from "./mcp-tool-errors.ts";
import type { McpToolDomainError } from "./mcp-tool-errors.ts";
import { RequestedMcpResource } from "./requested-mcp-resource.ts";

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
  failure: McpToolError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ListClientsTool = Tool.make("list_clients", {
  description: "List Clients in the authorized Workspace.",
  success: Schema.Array(Client),
  failure: McpToolError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ListActivitiesTool = Tool.make("list_activities", {
  description: "List Activities in the authorized Workspace.",
  success: Schema.Array(Activity),
  failure: McpToolError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ListWorkspaceMembersTool = Tool.make("list_workspace_members", {
  description: "List Workspace Members in the authorized Workspace.",
  success: Schema.Array(WorkspaceMemberListItem),
  failure: McpToolError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ListTimeEntriesTool = Tool.make("list_time_entries", {
  description:
    "List your Time Entries overlapping a UTC time range (start, end).",
  parameters: TimeRange,
  success: Schema.Array(TimeEntry),
  failure: McpToolError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const idempotencyKeyParameter = Schema.optionalKey(
  IdempotencyKey.annotate({
    description:
      "A new UUIDv7 for each write. The server refuses other formats, such as a UUIDv4. If you do not know if a call applied, for example after a timeout, call the tool again with the same arguments and the same idempotencyKey. The server applies the write once and returns its first result. A reused key returns that first result and ignores changed arguments, so never reuse a key for a different write. Without a key, the server makes one, and a retry can apply the write twice.",
  })
);

const CreateTimeEntryTool = Tool.make("create_time_entry", {
  description: "Create a Time Entry in the authorized Workspace.",
  parameters: Schema.Struct({
    ...Struct.omit(CreateTimeEntryCommand.fields, ["_tag", "timeEntryId"]),
    idempotencyKey: idempotencyKeyParameter,
    workspaceMemberId: Schema.optionalKey(
      CreateTimeEntryCommand.fields.workspaceMemberId
    ),
    projectId: Schema.optionalKey(CreateTimeEntryCommand.fields.projectId),
    activityId: Schema.optionalKey(CreateTimeEntryCommand.fields.activityId),
    notes: Schema.optionalKey(CreateTimeEntryCommand.fields.notes),
  }),
  success: CreateTimeEntryCommand.success,
  failure: McpToolError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Destructive, false)
  .annotate(Tool.OpenWorld, false);

const UpdateTimeEntryTool = Tool.make("update_time_entry", {
  description: "Update a Time Entry in the authorized Workspace.",
  parameters: Schema.Struct({
    ...Struct.omit(UpdateTimeEntryCommand.fields, ["_tag"]),
    idempotencyKey: idempotencyKeyParameter,
  }),
  success: UpdateTimeEntryCommand.success,
  failure: McpToolError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false);

const ListSpendsTool = Tool.make("list_spends", {
  description: "List Spend records in the authorized Workspace.",
  success: Schema.Array(SpendAllocation),
  failure: McpToolError,
  dependencies: [WorkspaceActor],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ListProjectBurnsTool = Tool.make("list_project_burns", {
  description:
    "List Project Budget burn summaries in the authorized Workspace.",
  success: Schema.Array(ProjectBurn),
  failure: McpToolError,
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
  ListSpendsTool,
  ListProjectBurnsTool
);

type RecountMcpToolName = keyof typeof RecountMcpToolkit.tools;

const mcpToolPermissions: Record<
  RecountMcpToolName,
  ReadonlyArray<WorkspacePermission>
> = {
  list_projects: ["project:read"],
  list_clients: ["client:read"],
  list_activities: ["activity:read"],
  list_workspace_members: ["workspace-member:read"],
  list_time_entries: ["time-entry:read-own"],
  create_time_entry: CreateTimeEntryCommand.access.permissions,
  update_time_entry: UpdateTimeEntryCommand.access.permissions,
  list_spends: ["spend:read", "billing:read"],
  list_project_burns: ["budget:read", "billing:read", "spend:read"],
};

export const mcpToolRequirements = Record.map(
  mcpToolPermissions,
  (permissions, toolName) => ({
    permissions,
    oauthScope: Option.getOrThrowWith(
      requiredOauthScope(permissions),
      () => new Error(`No OAuth scope grants the permissions of ${toolName}`)
    ),
  })
);

/**
 * A tool is offered when the live Workspace Role and the resource allow it. The grant does not
 * hide it, so a client that lacks the scope gets a step-up challenge instead of not found.
 */
export const isMcpToolOffered = (
  toolName: RecountMcpToolName,
  actor: WorkspaceActorShape,
  mcpResource: McpResource
) => {
  const resourcePermissions = permissionsOfOauthScopes(mcpResource.oauthScopes);

  return mcpToolRequirements[toolName].permissions.every(
    (permission) =>
      hasPermission(actor.role, permission) &&
      resourcePermissions.has(permission)
  );
};

const dispatchSingleSyncCommand = Effect.fnUntraced(function* <
  Rejection,
  Success extends Schema.Top & { readonly DecodingServices: never },
>(
  commandDefinition: {
    readonly rejection: Schema.Codec<Rejection, unknown>;
    readonly success: Success;
  },
  command: CreateTimeEntryCommand | UpdateTimeEntryCommand,
  idempotencyKey: IdempotencyKey
) {
  const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;
  const isRejection = Schema.is(commandDefinition.rejection);

  const results = yield* workspaceCommandDispatcher
    .dispatchSyncGroup({ idempotencyKey, commands: [command] })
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

    const runTool = <A, E extends McpToolDomainError, R>(
      effect: Effect.Effect<A, E, R>
    ) =>
      effect.pipe(
        withWorkspaceExecution,
        Effect.provide(executionServices),
        Effect.mapError(toMcpToolError)
      );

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

      create_time_entry: ({ idempotencyKey, ...input }) =>
        runTool(
          Effect.flatMap(WorkspaceActor, ({ workspaceMemberId }) =>
            dispatchSingleSyncCommand(
              CreateTimeEntryCommand,
              CreateTimeEntryCommand.make({
                ...input,
                workspaceMemberId: input.workspaceMemberId ?? workspaceMemberId,
              }),
              idempotencyKey ?? IdempotencyKey.make(generateUuid())
            )
          )
        ),

      update_time_entry: ({ idempotencyKey, ...input }) =>
        runTool(
          dispatchSingleSyncCommand(
            UpdateTimeEntryCommand,
            UpdateTimeEntryCommand.make(input),
            idempotencyKey ?? IdempotencyKey.make(generateUuid())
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

const isMcpToolName = Schema.is(
  Schema.Literals(Struct.keys(mcpToolRequirements))
);

const toolVisibility = McpServer.visibility(({ target }) =>
  Effect.gen(function* () {
    const workspaceActor = yield* WorkspaceActor;
    const requestedMcpResource = yield* RequestedMcpResource;

    return (
      isMcpToolName(target) &&
      isMcpToolOffered(target, workspaceActor, requestedMcpResource)
    );
  })
);

export const mcpToolsRegistrationsLayer = McpServer.toolkit(
  RecountMcpToolkit
).pipe(
  Layer.provide(toolVisibility.layer),
  Layer.provide(mcpToolHandlersLayer)
);
