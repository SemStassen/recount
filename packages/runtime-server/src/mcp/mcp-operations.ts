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
  ProjectBudget,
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
  SpendId,
  TimeEntryId,
  TimeRange,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { OauthScope, WorkspacePermission } from "@recount/kernel";
import { ProjectView } from "@recount/protocol/rpc/project";
import { Effect, Schema, Struct } from "effect";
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
  readonly scope: OauthScope;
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

export const mcpOperations = {
  list_time_entries: makeMcpOperation({
    name: "list_time_entries",
    title: "List Time Entries",
    description:
      "List your Time Entries overlapping the given UTC time range [start, end).",
    scope: "read",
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
    description:
      "Create a Time Entry. Omit workspaceMemberId to create it for yourself.",
    scope: "write",
    permissions: ["time-entry:write-own"],
    annotations: createAnnotations,
    parameters: Schema.Struct({
      interval: TimeEntry.fields.interval,
      projectId: Schema.optionalKey(TimeEntry.fields.projectId),
      activityId: Schema.optionalKey(TimeEntry.fields.activityId),
      notes: Schema.optionalKey(TimeEntry.fields.notes),
      workspaceMemberId: Schema.optionalKey(WorkspaceMemberId),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: TimeEntry,
    run: Effect.fnUntraced(function* (params) {
      const workspaceActor = yield* WorkspaceActor;

      const command = yield* CreateTimeEntryCommand.makeEffect({
        ...Struct.omit(params, ["idempotencyKey"]),
        workspaceMemberId:
          params.workspaceMemberId ?? workspaceActor.workspaceMemberId,
      }).pipe(Effect.orDie);

      return yield* dispatchSingleSyncCommand(
        CreateTimeEntryCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_time_entry: makeMcpOperation({
    name: "update_time_entry",
    title: "Update Time Entry",
    description: "Update fields on an existing Time Entry.",
    scope: "write",
    permissions: ["time-entry:write-own"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      timeEntryId: TimeEntryId,
      patch: UpdateTimeEntryCommand.fields.patch,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: TimeEntry,
    run: (params) =>
      dispatchSingleSyncCommand(
        UpdateTimeEntryCommand,
        UpdateTimeEntryCommand.make({
          timeEntryId: params.timeEntryId,
          patch: params.patch,
        }),
        params.idempotencyKey
      ),
  }),

  delete_time_entry: makeMcpOperation({
    name: "delete_time_entry",
    title: "Delete Time Entry",
    description: "Permanently delete a Time Entry.",
    scope: "write",
    permissions: ["time-entry:write-own"],
    annotations: deleteAnnotations,
    parameters: Schema.Struct({
      timeEntryId: TimeEntryId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: DeletedResult,
    run: (params) =>
      dispatchSingleSyncCommand(
        DeleteTimeEntryCommand,
        DeleteTimeEntryCommand.make({ timeEntryId: params.timeEntryId }),
        params.idempotencyKey
      ).pipe(Effect.as({ deleted: true as const })),
  }),

  list_projects: makeMcpOperation({
    name: "list_projects",
    title: "List Projects",
    description: "List all Projects in the Workspace.",
    scope: "read",
    permissions: ["project:read"],
    annotations: readAnnotations,
    parameters: EmptyParameters,
    success: Schema.Struct({ projects: Schema.Array(ProjectView) }),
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
    scope: "read",
    permissions: ["project:read"],
    annotations: readAnnotations,
    parameters: Schema.Struct({ projectId: ProjectId }),
    success: ProjectView,
    run: Effect.fnUntraced(function* ({ projectId }) {
      const projectQueries = yield* ProjectQueries;

      return yield* projectQueries.getById(projectId);
    }),
  }),

  create_project: makeMcpOperation({
    name: "create_project",
    title: "Create Project",
    description: "Create a new Project in the Workspace (Admin or Owner).",
    scope: "write",
    permissions: ["project:write"],
    annotations: createAnnotations,
    parameters: Schema.Struct({
      name: Project.fields.name,
      clientId: Schema.optionalKey(Project.fields.clientId),
      isBillable: Schema.optionalKey(Project.fields.isBillable),
      color: Schema.optionalKey(Project.fields.color),
      summary: Schema.optionalKey(Project.fields.summary),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Project,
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

  update_project: makeMcpOperation({
    name: "update_project",
    title: "Update Project",
    description: "Update fields on an existing Project (Admin or Owner).",
    scope: "write",
    permissions: ["project:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      projectId: ProjectId,
      patch: UpdateProjectCommand.fields.patch,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Project,
    run: (params) =>
      dispatchSingleSyncCommand(
        UpdateProjectCommand,
        UpdateProjectCommand.make({
          projectId: params.projectId,
          patch: params.patch,
        }),
        params.idempotencyKey
      ),
  }),

  archive_project: makeMcpOperation({
    name: "archive_project",
    title: "Archive Project",
    description:
      "Archive a Project so no new Time Entries can be assigned to it (Admin or Owner).",
    scope: "write",
    permissions: ["project:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      projectId: ProjectId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Project,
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

  unarchive_project: makeMcpOperation({
    name: "unarchive_project",
    title: "Unarchive Project",
    description: "Unarchive a previously archived Project (Admin or Owner).",
    scope: "write",
    permissions: ["project:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      projectId: ProjectId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Project,
    run: (params) =>
      dispatchSingleSyncCommand(
        UnarchiveProjectCommand,
        UnarchiveProjectCommand.make({ projectId: params.projectId }),
        params.idempotencyKey
      ),
  }),

  delete_project: makeMcpOperation({
    name: "delete_project",
    title: "Delete Project",
    description:
      "Permanently delete a Project that has no Time Entries or Spend (Admin or Owner).",
    scope: "write",
    permissions: ["project:write"],
    annotations: deleteAnnotations,
    parameters: Schema.Struct({
      projectId: ProjectId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: DeletedResult,
    run: (params) =>
      dispatchSingleSyncCommand(
        DeleteProjectCommand,
        DeleteProjectCommand.make({ projectId: params.projectId }),
        params.idempotencyKey
      ).pipe(Effect.as({ deleted: true as const })),
  }),

  list_clients: makeMcpOperation({
    name: "list_clients",
    title: "List Clients",
    description: "List all Clients in the Workspace.",
    scope: "read",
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
    scope: "read",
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
    scope: "write",
    permissions: ["client:write"],
    annotations: createAnnotations,
    parameters: Schema.Struct({
      name: Client.fields.name,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Client,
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

  update_client: makeMcpOperation({
    name: "update_client",
    title: "Update Client",
    description: "Update fields on an existing Client (Admin or Owner).",
    scope: "write",
    permissions: ["client:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      clientId: ClientId,
      patch: UpdateClientCommand.fields.patch,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Client,
    run: (params) =>
      dispatchSingleSyncCommand(
        UpdateClientCommand,
        UpdateClientCommand.make({
          clientId: params.clientId,
          patch: params.patch,
        }),
        params.idempotencyKey
      ),
  }),

  archive_client: makeMcpOperation({
    name: "archive_client",
    title: "Archive Client",
    description:
      "Archive a Client so no new Projects can be assigned to it (Admin or Owner).",
    scope: "write",
    permissions: ["client:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      clientId: ClientId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Client,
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

  unarchive_client: makeMcpOperation({
    name: "unarchive_client",
    title: "Unarchive Client",
    description: "Unarchive a previously archived Client (Admin or Owner).",
    scope: "write",
    permissions: ["client:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      clientId: ClientId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Client,
    run: (params) =>
      dispatchSingleSyncCommand(
        UnarchiveClientCommand,
        UnarchiveClientCommand.make({ clientId: params.clientId }),
        params.idempotencyKey
      ),
  }),

  delete_client: makeMcpOperation({
    name: "delete_client",
    title: "Delete Client",
    description:
      "Permanently delete a Client that has no Projects (Admin or Owner).",
    scope: "write",
    permissions: ["client:write"],
    annotations: deleteAnnotations,
    parameters: Schema.Struct({
      clientId: ClientId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: DeletedResult,
    run: (params) =>
      dispatchSingleSyncCommand(
        DeleteClientCommand,
        DeleteClientCommand.make({ clientId: params.clientId }),
        params.idempotencyKey
      ).pipe(Effect.as({ deleted: true as const })),
  }),

  list_activities: makeMcpOperation({
    name: "list_activities",
    title: "List Activities",
    description: "List all Activities in the Workspace.",
    scope: "read",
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
    scope: "read",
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
    scope: "write",
    permissions: ["activity:write"],
    annotations: createAnnotations,
    parameters: Schema.Struct({
      name: Activity.fields.name,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Activity,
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

  update_activity: makeMcpOperation({
    name: "update_activity",
    title: "Update Activity",
    description: "Update fields on an existing Activity (Admin or Owner).",
    scope: "write",
    permissions: ["activity:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      activityId: ActivityId,
      patch: UpdateActivityCommand.fields.patch,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Activity,
    run: (params) =>
      dispatchSingleSyncCommand(
        UpdateActivityCommand,
        UpdateActivityCommand.make({
          activityId: params.activityId,
          patch: params.patch,
        }),
        params.idempotencyKey
      ),
  }),

  archive_activity: makeMcpOperation({
    name: "archive_activity",
    title: "Archive Activity",
    description:
      "Archive an Activity so no new Time Entries can use it (Admin or Owner).",
    scope: "write",
    permissions: ["activity:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      activityId: ActivityId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Activity,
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

  unarchive_activity: makeMcpOperation({
    name: "unarchive_activity",
    title: "Unarchive Activity",
    description: "Unarchive a previously archived Activity (Admin or Owner).",
    scope: "write",
    permissions: ["activity:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      activityId: ActivityId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Activity,
    run: (params) =>
      dispatchSingleSyncCommand(
        UnarchiveActivityCommand,
        UnarchiveActivityCommand.make({ activityId: params.activityId }),
        params.idempotencyKey
      ),
  }),

  delete_activity: makeMcpOperation({
    name: "delete_activity",
    title: "Delete Activity",
    description:
      "Permanently delete an Activity that has no Time Entries (Admin or Owner).",
    scope: "write",
    permissions: ["activity:write"],
    annotations: deleteAnnotations,
    parameters: Schema.Struct({
      activityId: ActivityId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: DeletedResult,
    run: (params) =>
      dispatchSingleSyncCommand(
        DeleteActivityCommand,
        DeleteActivityCommand.make({ activityId: params.activityId }),
        params.idempotencyKey
      ).pipe(Effect.as({ deleted: true as const })),
  }),

  get_billing: makeMcpOperation({
    name: "get_billing",
    title: "Get Billing",
    description:
      "Get the Workspace Billing Settings and Hourly Rates (Admin or Owner).",
    scope: "read",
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
    scope: "write",
    permissions: ["billing:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      target: HourlyRateTarget,
      amount: Schema.NullOr(HourlyRateAmountFromString),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Schema.Struct({ hourlyRate: Schema.NullOr(HourlyRate) }),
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
    scope: "read",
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
    scope: "write",
    permissions: ["budget:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      projectId: ProjectId,
      amount: Schema.NullOr(ProjectBudgetAmountFromString),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Schema.Struct({ projectBudget: Schema.NullOr(ProjectBudget) }),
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
    scope: "read",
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
    scope: "write",
    permissions: ["spend:write"],
    annotations: createAnnotations,
    parameters: Schema.Struct({
      target: Spend.fields.target,
      period: Spend.fields.period,
      amount: SpendAmountFromString,
      vendor: Spend.fields.vendor,
      notes: Schema.optionalKey(Spend.fields.notes),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Spend,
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
    scope: "write",
    permissions: ["spend:write"],
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      spendId: SpendId,
      patch: McpSpendPatch,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: Spend,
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

  delete_spend: makeMcpOperation({
    name: "delete_spend",
    title: "Delete Spend",
    description: "Permanently delete a Spend entry (Admin or Owner).",
    scope: "write",
    permissions: ["spend:write"],
    annotations: deleteAnnotations,
    parameters: Schema.Struct({
      spendId: SpendId,
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: DeletedResult,
    run: (params) =>
      dispatchSingleSyncCommand(
        DeleteSpendCommand,
        DeleteSpendCommand.make({ spendId: params.spendId }),
        params.idempotencyKey
      ).pipe(Effect.as({ deleted: true as const })),
  }),

  get_self_workspace_member: makeMcpOperation({
    name: "get_self_workspace_member",
    title: "Get Current Workspace Member",
    description: "Get the authenticated Workspace Member for this Workspace.",
    scope: "read",
    permissions: ["workspace-member:read"],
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
    scope: "read",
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
    Object.values(mcpOperations).map((operation) => [
      operation.name,
      operation.scope,
    ])
  );
