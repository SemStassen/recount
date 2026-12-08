import {
  Activity,
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "@recount/domain/activity";
import {
  BillingSettings,
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import {
  ProjectBudgetAmountFromString,
  ProjectBurn,
  SetProjectBudgetCommand,
} from "@recount/domain/budget";
import {
  ArchiveClientCommand,
  Client,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "@recount/domain/client";
import type { SyncCommand } from "@recount/domain/command";
import { IntegrationProvider } from "@recount/domain/connector";
import {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  Project,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "@recount/domain/project";
import {
  CreateSpendCommand,
  DeleteSpendCommand,
  Spend,
  SpendAmountFromString,
  SpendAllocation,
  UpdateSpendCommand,
} from "@recount/domain/spend";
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
  ActivityId,
  ClientId,
  EmailAddress,
  ProjectId,
  requiredOauthScope,
  SpendId,
  TimeRange,
  WorkspaceActor,
} from "@recount/kernel";
import type { OauthScope, WorkspacePermission } from "@recount/kernel";
import { Effect, Option, Schema, Struct } from "effect";
import { Tool } from "effect/ai";

import { ActivityQueries } from "#capabilities/activity";
import { BillingQueries } from "#capabilities/billing";
import { BudgetQueries } from "#capabilities/budget";
import { ClientQueries } from "#capabilities/client";
import { ProjectQueries } from "#capabilities/project";
import { SpendQueries } from "#capabilities/spend";
import { TimeEntryQueries } from "#capabilities/time-entry";
import { WorkspaceMemberQueries } from "#capabilities/workspace-member";

import { McpToolError } from "./mcp-tool-errors.ts";
import type { McpToolDomainError } from "./mcp-tool-errors.ts";
import {
  dispatchSingleSyncCommand,
  idempotencyKeyParameter,
} from "./mcp-write.ts";

const EmptyParameters = Tool.EmptyParams;

const DeletedResult = Schema.Struct({
  deleted: Schema.Literal(true),
});

const BillingOverview = Schema.Struct({
  settings: BillingSettings,
  hourlyRates: Schema.Array(HourlyRate),
});

const McpProject = Schema.Struct({
  ...Project.fields,
  externalProject: Schema.NullOr(
    Schema.Struct({
      provider: IntegrationProvider,
    })
  ),
});

const McpActiveWorkspaceMember = Schema.Struct({
  ...Struct.omit(ActiveWorkspaceMember.fields, ["avatarFileId"]),
  createdAt: Schema.DateTimeUtc,
});

const McpInactiveWorkspaceMember = Schema.Struct({
  ...Struct.omit(InactiveWorkspaceMember.fields, ["avatarFileId"]),
  emails: Schema.Array(EmailAddress),
  createdAt: Schema.DateTimeUtc,
});

const McpWorkspaceMember = Schema.Union([
  McpActiveWorkspaceMember,
  McpInactiveWorkspaceMember,
]);

const McpSpendPatch = Schema.Struct({
  target: Schema.optionalKey(Spend.fields.target),
  period: Schema.optionalKey(Spend.fields.period),
  amount: Schema.optionalKey(SpendAmountFromString),
  vendor: Schema.optionalKey(Spend.fields.vendor),
  notes: Schema.optionalKey(Spend.fields.notes),
});

interface McpOperationAnnotations {
  readonly isReadonly: boolean;
  readonly isDestructive: boolean;
  readonly isIdempotent: boolean;
}

interface McpOperationDefinition<
  Name extends string,
  Parameters extends Schema.Top & { readonly DecodingServices: never },
  Success extends Schema.Top & { readonly EncodingServices: never },
  R,
> {
  readonly name: Name;
  readonly title: string;
  readonly description: string;
  readonly permissions: ReadonlyArray<WorkspacePermission>;
  readonly annotations: McpOperationAnnotations;
  readonly parameters: Parameters;
  readonly success: Success;
  readonly run: (
    params: Parameters["Type"]
  ) => Effect.Effect<Success["Type"], McpToolDomainError, R>;
}

const makeMcpOperation = <
  const Name extends string,
  Parameters extends Schema.Top & { readonly DecodingServices: never },
  Success extends Schema.Top & { readonly EncodingServices: never },
  R,
>(
  definition: McpOperationDefinition<Name, Parameters, Success, R>
) => {
  const scope =
    definition.permissions.length === 0
      ? undefined
      : Option.getOrThrowWith(
          requiredOauthScope(definition.permissions),
          () =>
            new Error(
              `No OAuth scope grants ${definition.permissions.join(", ")} for MCP tool ${definition.name}`
            )
        );

  const tool = Tool.make(definition.name, {
    description: definition.description,
    parameters: definition.parameters,
    success: definition.success,
    failure: McpToolError,
    dependencies: [WorkspaceActor],
  })
    .annotate(Tool.Title, definition.title)
    .annotate(Tool.Readonly, definition.annotations.isReadonly)
    .annotate(Tool.Destructive, definition.annotations.isDestructive)
    .annotate(Tool.Idempotent, definition.annotations.isIdempotent)
    .annotate(Tool.OpenWorld, false);

  return {
    ...definition,
    scope,
    tool,
  };
};

const readAnnotations: McpOperationAnnotations = {
  isReadonly: true,
  isDestructive: false,
  isIdempotent: true,
};

const createAnnotations: McpOperationAnnotations = {
  isReadonly: false,
  isDestructive: false,
  isIdempotent: false,
};

const updateAnnotations: McpOperationAnnotations = {
  isReadonly: false,
  isDestructive: false,
  isIdempotent: true,
};

const deleteAnnotations: McpOperationAnnotations = {
  isReadonly: false,
  isDestructive: true,
  isIdempotent: false,
};

type McpCommandFields = Record<
  string,
  Schema.Top & { readonly DecodingServices: never }
>;

const IdempotencyKeyField = Schema.Struct({
  idempotencyKey: idempotencyKeyParameter,
});

interface SyncCommandForMcp<
  Fields extends McpCommandFields,
  Rejection,
  Success extends Schema.Top & {
    readonly DecodingServices: never;
    readonly EncodingServices: never;
  },
>
  extends Schema.Top {
  readonly Type: SyncCommand;
  readonly DecodingServices: never;
  readonly tag: SyncCommand["_tag"];
  readonly fields: Fields;
  readonly access: {
    readonly permissions: ReadonlyArray<WorkspacePermission>;
  };
  readonly rejection: Schema.Codec<Rejection, unknown>;
  readonly success: Success;
}

const makeSyncCommandMcpOperation = <
  const Name extends string,
  const Fields extends McpCommandFields,
  Rejection extends McpToolDomainError,
  Success extends Schema.Top & {
    readonly DecodingServices: never;
    readonly EncodingServices: never;
  },
>(
  command: SyncCommandForMcp<Fields, Rejection, Success>,
  options: {
    readonly name: Name;
    readonly title: string;
    readonly description: string;
    readonly annotations: McpOperationAnnotations;
  }
) => {
  const commandFields: Omit<Fields, "_tag"> = Struct.omit(command.fields, [
    "_tag",
  ]);

  const Parameters = Schema.Struct({
    ...commandFields,
    idempotencyKey: idempotencyKeyParameter,
  });

  const CommandType = Schema.toType(command);

  return makeMcpOperation({
    ...options,
    permissions: command.access.permissions,
    parameters: Parameters,
    success: command.success,
    run: Effect.fnUntraced(function* (params) {
      const { idempotencyKey } = yield* Schema.decodeUnknownEffect(
        IdempotencyKeyField
      )(params).pipe(Effect.orDie);

      const syncCommand = yield* Schema.decodeUnknownEffect(CommandType)({
        ...params,
        _tag: command.tag,
      }).pipe(Effect.orDie);

      return yield* dispatchSingleSyncCommand(
        command,
        syncCommand,
        idempotencyKey
      );
    }),
  });
};

const makeDeleteCommandMcpOperation = <
  const Name extends string,
  const Fields extends McpCommandFields,
  Rejection extends McpToolDomainError,
  Success extends Schema.Top & {
    readonly DecodingServices: never;
    readonly EncodingServices: never;
  },
>(
  command: SyncCommandForMcp<Fields, Rejection, Success>,
  options: {
    readonly name: Name;
    readonly title: string;
    readonly description: string;
  }
) => {
  const commandFields: Omit<Fields, "_tag"> = Struct.omit(command.fields, [
    "_tag",
  ]);

  const Parameters = Schema.Struct({
    ...commandFields,
    idempotencyKey: idempotencyKeyParameter,
  });

  const CommandType = Schema.toType(command);

  return makeMcpOperation({
    ...options,
    annotations: deleteAnnotations,
    permissions: command.access.permissions,
    parameters: Parameters,
    success: DeletedResult,
    run: Effect.fnUntraced(function* (params) {
      const { idempotencyKey } = yield* Schema.decodeUnknownEffect(
        IdempotencyKeyField
      )(params).pipe(Effect.orDie);

      const syncCommand = yield* Schema.decodeUnknownEffect(CommandType)({
        ...params,
        _tag: command.tag,
      }).pipe(Effect.orDie);

      yield* dispatchSingleSyncCommand(command, syncCommand, idempotencyKey);

      return { deleted: true as const };
    }),
  });
};

export const mcpOperations = {
  list_time_entries: makeMcpOperation({
    name: "list_time_entries",
    title: "List Time Entries",
    description:
      "List your Time Entries overlapping the given UTC time range [start, end).",
    permissions: ["time-entry:read-own"],
    annotations: readAnnotations,
    parameters: TimeRange,
    success: Schema.Struct({ timeEntries: Schema.Array(TimeEntry) }),
    run: Effect.fnUntraced(function* (range) {
      const timeEntryQueries = yield* TimeEntryQueries;
      const timeEntries = yield* timeEntryQueries.list(range);

      return { timeEntries };
    }),
  }),

  create_time_entry: makeMcpOperation({
    name: "create_time_entry",
    title: "Create Time Entry",
    description: "Create a Time Entry for yourself.",
    permissions: CreateTimeEntryCommand.access.permissions,
    annotations: createAnnotations,
    parameters: Schema.Struct({
      interval: TimeEntry.fields.interval,
      projectId: Schema.optionalKey(TimeEntry.fields.projectId),
      activityId: Schema.optionalKey(TimeEntry.fields.activityId),
      notes: Schema.optionalKey(TimeEntry.fields.notes),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: CreateTimeEntryCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const workspaceActor = yield* WorkspaceActor;

      const command = yield* CreateTimeEntryCommand.makeEffect({
        ...Struct.omit(params, ["idempotencyKey"]),
        workspaceMemberId: workspaceActor.workspaceMemberId,
      }).pipe(Effect.orDie);

      return yield* dispatchSingleSyncCommand(
        CreateTimeEntryCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_time_entry: makeSyncCommandMcpOperation(UpdateTimeEntryCommand, {
    name: "update_time_entry",
    title: "Update Time Entry",
    description: "Update fields on an existing Time Entry.",
    annotations: updateAnnotations,
  }),

  delete_time_entry: makeDeleteCommandMcpOperation(DeleteTimeEntryCommand, {
    name: "delete_time_entry",
    title: "Delete Time Entry",
    description: "Permanently delete a Time Entry.",
  }),

  list_projects: makeMcpOperation({
    name: "list_projects",
    title: "List Projects",
    description: "List all Projects in the Workspace.",
    permissions: ["project:read"],
    annotations: readAnnotations,
    parameters: EmptyParameters,
    success: Schema.Struct({ projects: Schema.Array(McpProject) }),
    run: Effect.fnUntraced(function* () {
      const projectQueries = yield* ProjectQueries;
      const projects = yield* projectQueries.list;

      return { projects };
    }),
  }),

  get_project: makeMcpOperation({
    name: "get_project",
    title: "Get Project",
    description: "Get a single Project by its projectId.",
    permissions: ["project:read"],
    annotations: readAnnotations,
    parameters: Schema.Struct({ projectId: ProjectId }),
    success: McpProject,
    run: Effect.fnUntraced(function* ({ projectId }) {
      const projectQueries = yield* ProjectQueries;

      return yield* projectQueries.getById(projectId);
    }),
  }),

  create_project: makeMcpOperation({
    name: "create_project",
    title: "Create Project",
    description: "Create a new Project in the Workspace (Admin or Owner).",
    permissions: CreateProjectCommand.access.permissions,
    annotations: createAnnotations,
    parameters: Schema.Struct({
      name: Project.fields.name,
      clientId: Schema.optionalKey(Project.fields.clientId),
      isBillable: Schema.optionalKey(Project.fields.isBillable),
      color: Schema.optionalKey(Project.fields.color),
      summary: Schema.optionalKey(Project.fields.summary),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: CreateProjectCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* CreateProjectCommand.makeEffect(
        Struct.omit(params, ["idempotencyKey"])
      ).pipe(Effect.orDie);

      return yield* dispatchSingleSyncCommand(
        CreateProjectCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_project: makeSyncCommandMcpOperation(UpdateProjectCommand, {
    name: "update_project",
    title: "Update Project",
    description: "Update fields on an existing Project (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  archive_project: makeMcpOperation({
    name: "archive_project",
    title: "Archive Project",
    description:
      "Archive a Project so no new Time Entries can be assigned to it (Admin or Owner).",
    permissions: ArchiveProjectCommand.access.permissions,
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      projectId: ProjectId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: ArchiveProjectCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* ArchiveProjectCommand.makeEffect({
        projectId: params.projectId,
      }).pipe(Effect.orDie);

      return yield* dispatchSingleSyncCommand(
        ArchiveProjectCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  unarchive_project: makeSyncCommandMcpOperation(UnarchiveProjectCommand, {
    name: "unarchive_project",
    title: "Unarchive Project",
    description: "Unarchive a previously archived Project (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  delete_project: makeDeleteCommandMcpOperation(DeleteProjectCommand, {
    name: "delete_project",
    title: "Delete Project",
    description:
      "Permanently delete a Project that has no Time Entries or Spend (Admin or Owner).",
  }),

  list_clients: makeMcpOperation({
    name: "list_clients",
    title: "List Clients",
    description: "List all Clients in the Workspace.",
    permissions: ["client:read"],
    annotations: readAnnotations,
    parameters: EmptyParameters,
    success: Schema.Struct({ clients: Schema.Array(Client) }),
    run: Effect.fnUntraced(function* () {
      const clientQueries = yield* ClientQueries;
      const clients = yield* clientQueries.list;

      return { clients };
    }),
  }),

  get_client: makeMcpOperation({
    name: "get_client",
    title: "Get Client",
    description: "Get a single Client by its clientId.",
    permissions: ["client:read"],
    annotations: readAnnotations,
    parameters: Schema.Struct({ clientId: ClientId }),
    success: Client,
    run: Effect.fnUntraced(function* ({ clientId }) {
      const clientQueries = yield* ClientQueries;

      return yield* clientQueries.getById(clientId);
    }),
  }),

  create_client: makeMcpOperation({
    name: "create_client",
    title: "Create Client",
    description: "Create a new Client in the Workspace (Admin or Owner).",
    permissions: CreateClientCommand.access.permissions,
    annotations: createAnnotations,
    parameters: Schema.Struct({
      name: Client.fields.name,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: CreateClientCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* CreateClientCommand.makeEffect({
        name: params.name,
      }).pipe(Effect.orDie);

      return yield* dispatchSingleSyncCommand(
        CreateClientCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_client: makeSyncCommandMcpOperation(UpdateClientCommand, {
    name: "update_client",
    title: "Update Client",
    description: "Update fields on an existing Client (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  archive_client: makeMcpOperation({
    name: "archive_client",
    title: "Archive Client",
    description:
      "Archive a Client so no new Projects can be assigned to it (Admin or Owner).",
    permissions: ArchiveClientCommand.access.permissions,
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      clientId: ClientId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: ArchiveClientCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* ArchiveClientCommand.makeEffect({
        clientId: params.clientId,
      }).pipe(Effect.orDie);

      return yield* dispatchSingleSyncCommand(
        ArchiveClientCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  unarchive_client: makeSyncCommandMcpOperation(UnarchiveClientCommand, {
    name: "unarchive_client",
    title: "Unarchive Client",
    description: "Unarchive a previously archived Client (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  delete_client: makeDeleteCommandMcpOperation(DeleteClientCommand, {
    name: "delete_client",
    title: "Delete Client",
    description:
      "Permanently delete a Client that has no Projects (Admin or Owner).",
  }),

  list_activities: makeMcpOperation({
    name: "list_activities",
    title: "List Activities",
    description: "List all Activities in the Workspace.",
    permissions: ["activity:read"],
    annotations: readAnnotations,
    parameters: EmptyParameters,
    success: Schema.Struct({ activities: Schema.Array(Activity) }),
    run: Effect.fnUntraced(function* () {
      const activityQueries = yield* ActivityQueries;
      const activities = yield* activityQueries.list;

      return { activities };
    }),
  }),

  get_activity: makeMcpOperation({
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

  create_activity: makeMcpOperation({
    name: "create_activity",
    title: "Create Activity",
    description: "Create a new Activity in the Workspace (Admin or Owner).",
    permissions: CreateActivityCommand.access.permissions,
    annotations: createAnnotations,
    parameters: Schema.Struct({
      name: Activity.fields.name,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: CreateActivityCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* CreateActivityCommand.makeEffect({
        name: params.name,
      }).pipe(Effect.orDie);

      return yield* dispatchSingleSyncCommand(
        CreateActivityCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_activity: makeSyncCommandMcpOperation(UpdateActivityCommand, {
    name: "update_activity",
    title: "Update Activity",
    description: "Update fields on an existing Activity (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  archive_activity: makeMcpOperation({
    name: "archive_activity",
    title: "Archive Activity",
    description:
      "Archive an Activity so no new Time Entries can use it (Admin or Owner).",
    permissions: ArchiveActivityCommand.access.permissions,
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      activityId: ActivityId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: ArchiveActivityCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* ArchiveActivityCommand.makeEffect({
        activityId: params.activityId,
      }).pipe(Effect.orDie);

      return yield* dispatchSingleSyncCommand(
        ArchiveActivityCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  unarchive_activity: makeSyncCommandMcpOperation(UnarchiveActivityCommand, {
    name: "unarchive_activity",
    title: "Unarchive Activity",
    description: "Unarchive a previously archived Activity (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  delete_activity: makeDeleteCommandMcpOperation(DeleteActivityCommand, {
    name: "delete_activity",
    title: "Delete Activity",
    description:
      "Permanently delete an Activity that has no Time Entries (Admin or Owner).",
  }),

  get_billing: makeMcpOperation({
    name: "get_billing",
    title: "Get Billing",
    description:
      "Get the Workspace Billing Settings and Hourly Rates (Admin or Owner).",
    permissions: ["billing:read"],
    annotations: readAnnotations,
    parameters: EmptyParameters,
    success: BillingOverview,
    run: Effect.fnUntraced(function* () {
      const billingQueries = yield* BillingQueries;

      return yield* billingQueries.get;
    }),
  }),

  set_hourly_rate: makeMcpOperation({
    name: "set_hourly_rate",
    title: "Set Hourly Rate",
    description:
      "Set or clear (null) the Hourly Rate for the Workspace, a Client, or a Project (Admin or Owner).",
    permissions: SetHourlyRateCommand.access.permissions,
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      target: HourlyRateTarget,
      amount: Schema.NullOr(HourlyRateAmountFromString),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Schema.Struct({ hourlyRate: SetHourlyRateCommand.success }),
    run: (params) =>
      dispatchSingleSyncCommand(
        SetHourlyRateCommand,
        SetHourlyRateCommand.make({
          target: params.target,
          amount: params.amount,
        }),
        params.idempotencyKey
      ).pipe(Effect.map((hourlyRate) => ({ hourlyRate }))),
  }),

  list_project_burns: makeMcpOperation({
    name: "list_project_burns",
    title: "List Project Burns",
    description:
      "List Project Burn (tracked time value, Spend, Project Budget, and overspent status) for every Project (Admin or Owner).",
    permissions: ["budget:read", "billing:read", "spend:read"],
    annotations: readAnnotations,
    parameters: EmptyParameters,
    success: Schema.Struct({ projectBurns: Schema.Array(ProjectBurn) }),
    run: Effect.fnUntraced(function* () {
      const budgetQueries = yield* BudgetQueries;
      const projectBurns = yield* budgetQueries.listProjectBurns;

      return { projectBurns };
    }),
  }),

  set_project_budget: makeMcpOperation({
    name: "set_project_budget",
    title: "Set Project Budget",
    description:
      "Set or clear (null) the Project Budget for a Project (Admin or Owner).",
    permissions: SetProjectBudgetCommand.access.permissions,
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      projectId: ProjectId,
      amount: Schema.NullOr(ProjectBudgetAmountFromString),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Schema.Struct({ projectBudget: SetProjectBudgetCommand.success }),
    run: (params) =>
      dispatchSingleSyncCommand(
        SetProjectBudgetCommand,
        SetProjectBudgetCommand.make({
          projectId: params.projectId,
          amount: params.amount,
        }),
        params.idempotencyKey
      ).pipe(Effect.map((projectBudget) => ({ projectBudget }))),
  }),

  list_spends: makeMcpOperation({
    name: "list_spends",
    title: "List Spends",
    description:
      "List all Spend records and their Project Spend Shares (Admin or Owner).",
    permissions: ["spend:read", "billing:read"],
    annotations: readAnnotations,
    parameters: EmptyParameters,
    success: Schema.Struct({ spends: Schema.Array(SpendAllocation) }),
    run: Effect.fnUntraced(function* () {
      const spendQueries = yield* SpendQueries;
      const spends = yield* spendQueries.list;

      return { spends };
    }),
  }),

  create_spend: makeMcpOperation({
    name: "create_spend",
    title: "Create Spend",
    description:
      "Record a Spend entry for a Project or Workspace Member (Admin or Owner).",
    permissions: CreateSpendCommand.access.permissions,
    annotations: createAnnotations,
    parameters: Schema.Struct({
      target: Spend.fields.target,
      period: Spend.fields.period,
      amount: SpendAmountFromString,
      vendor: Spend.fields.vendor,
      notes: Schema.optionalKey(Spend.fields.notes),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: CreateSpendCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* CreateSpendCommand.makeEffect(
        Struct.omit(params, ["idempotencyKey"])
      ).pipe(Effect.orDie);

      return yield* dispatchSingleSyncCommand(
        CreateSpendCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_spend: makeMcpOperation({
    name: "update_spend",
    title: "Update Spend",
    description: "Update an existing Spend entry (Admin or Owner).",
    permissions: UpdateSpendCommand.access.permissions,
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      spendId: SpendId,
      patch: McpSpendPatch,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: UpdateSpendCommand.success,
    run: (params) =>
      dispatchSingleSyncCommand(
        UpdateSpendCommand,
        UpdateSpendCommand.make({
          spendId: params.spendId,
          patch: params.patch,
        }),
        params.idempotencyKey
      ),
  }),

  delete_spend: makeDeleteCommandMcpOperation(DeleteSpendCommand, {
    name: "delete_spend",
    title: "Delete Spend",
    description: "Permanently delete a Spend entry (Admin or Owner).",
  }),

  get_self_workspace_member: makeMcpOperation({
    name: "get_self_workspace_member",
    title: "Get Current Workspace Member",
    description: "Get the authenticated Workspace Member for this Workspace.",
    permissions: [],
    annotations: readAnnotations,
    parameters: EmptyParameters,
    success: McpActiveWorkspaceMember,
    run: Effect.fnUntraced(function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;

      return yield* workspaceMemberQueries.getSelf;
    }),
  }),

  list_workspace_members: makeMcpOperation({
    name: "list_workspace_members",
    title: "List Workspace Members",
    description: "List all Workspace Members in the Workspace.",
    permissions: ["workspace-member:read"],
    annotations: readAnnotations,
    parameters: EmptyParameters,
    success: Schema.Struct({
      workspaceMembers: Schema.Array(McpWorkspaceMember),
    }),
    run: Effect.fnUntraced(function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;
      const workspaceMembers = yield* workspaceMemberQueries.list;

      return { workspaceMembers };
    }),
  }),
} as const;

export const mcpToolScopeByName: Readonly<Record<string, OauthScope>> =
  Object.fromEntries(
    Object.values(mcpOperations).flatMap((operation) =>
      operation.scope === undefined ? [] : [[operation.name, operation.scope]]
    )
  );

export const mcpToolPermissionsByName: Readonly<
  Record<string, ReadonlyArray<WorkspacePermission>>
> = Object.fromEntries(
  Object.values(mcpOperations).map((operation) => [
    operation.name,
    operation.permissions,
  ])
);
