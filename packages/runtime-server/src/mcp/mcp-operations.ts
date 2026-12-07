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
  IdempotencyKey,
  TimeRange,
  WorkspaceActor,
} from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
import { ProjectView } from "@recount/protocol/rpc/project";
import { Effect, Record, Schema, Struct } from "effect";

import { ActivityQueries } from "#capabilities/activity";
import { BudgetQueries } from "#capabilities/budget";
import { ClientQueries } from "#capabilities/client";
import { ProjectQueries } from "#capabilities/project";
import { SpendQueries } from "#capabilities/spend";
import { TimeEntryQueries } from "#capabilities/time-entry";
import { WorkspaceMemberQueries } from "#capabilities/workspace-member";
import { withWorkspaceExecution } from "#execution";

import { oauthScopeOf } from "./mcp-auth.ts";
import { invalidInputToolError, toMcpToolError } from "./mcp-tool-errors.ts";
import type { McpToolDomainError } from "./mcp-tool-errors.ts";
import {
  dispatchSingleSyncCommand,
  idempotencyKeyParameter,
} from "./mcp-write.ts";

interface McpOperation<
  Input extends Schema.Top,
  Success extends Schema.Top,
  R,
> {
  readonly description: string;
  readonly input: Input;
  readonly success: Success;
  readonly permissions: ReadonlyArray<WorkspacePermission>;
  readonly run: (
    input: Input["Type"]
  ) => Effect.Effect<Success["Type"], McpToolDomainError, R>;
}

/** Every operation gets the same `call` type, so a caller can call one by name. */
const makeMcpOperation = <
  Input extends Schema.Top & { readonly DecodingServices: never },
  Success extends Schema.Top & { readonly EncodingServices: never },
  R,
>(
  operation: McpOperation<Input, Success, R>
) => ({
  ...operation,
  call: Effect.fnUntraced(function* (input: Schema.Json) {
    const decoded = yield* Schema.decodeEffect(
      Schema.toCodecJson(operation.input)
    )(input).pipe(
      Effect.mapError((error) => invalidInputToolError(error.message))
    );

    const success = yield* operation
      .run(decoded)
      .pipe(Effect.mapError(toMcpToolError));

    return yield* Schema.encodeEffect(Schema.toCodecJson(operation.success))(
      success
    ).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.Json)),
      Effect.orDie
    );
  }, withWorkspaceExecution),
});

const NoInput = Schema.Struct({});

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

const mcpOperationDefinitions = {
  listProjects: makeMcpOperation({
    description: "List Projects in the authorized Workspace.",
    input: NoInput,
    success: Schema.Array(ProjectView),
    permissions: ["project:read"],
    run: () => Effect.flatMap(ProjectQueries, (queries) => queries.list),
  }),
  listClients: makeMcpOperation({
    description: "List Clients in the authorized Workspace.",
    input: NoInput,
    success: Schema.Array(Client),
    permissions: ["client:read"],
    run: () => Effect.flatMap(ClientQueries, (queries) => queries.list),
  }),
  listActivities: makeMcpOperation({
    description: "List Activities in the authorized Workspace.",
    input: NoInput,
    success: Schema.Array(Activity),
    permissions: ["activity:read"],
    run: () => Effect.flatMap(ActivityQueries, (queries) => queries.list),
  }),
  listWorkspaceMembers: makeMcpOperation({
    description: "List Workspace Members in the authorized Workspace.",
    input: NoInput,
    success: Schema.Array(WorkspaceMemberListItem),
    permissions: ["workspace-member:read"],
    run: () =>
      Effect.flatMap(WorkspaceMemberQueries, (queries) => queries.list),
  }),
  listTimeEntries: makeMcpOperation({
    description:
      "List your Time Entries overlapping a UTC time range (start, end).",
    input: TimeRange,
    success: Schema.Array(TimeEntry),
    permissions: ["time-entry:read-own"],
    run: (range) =>
      Effect.flatMap(TimeEntryQueries, (queries) => queries.list(range)),
  }),
  createTimeEntry: makeMcpOperation({
    description: "Create a Time Entry in the authorized Workspace.",
    input: Schema.Struct({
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
    permissions: CreateTimeEntryCommand.access.permissions,
    run: ({ idempotencyKey, ...input }) =>
      Effect.flatMap(WorkspaceActor, ({ workspaceMemberId }) =>
        dispatchSingleSyncCommand(
          CreateTimeEntryCommand,
          CreateTimeEntryCommand.make({
            ...input,
            workspaceMemberId: input.workspaceMemberId ?? workspaceMemberId,
          }),
          idempotencyKey ?? IdempotencyKey.make(generateUuid())
        )
      ),
  }),
  updateTimeEntry: makeMcpOperation({
    description: "Update a Time Entry in the authorized Workspace.",
    input: Schema.Struct({
      ...Struct.omit(UpdateTimeEntryCommand.fields, ["_tag"]),
      idempotencyKey: idempotencyKeyParameter,
    }),
    success: UpdateTimeEntryCommand.success,
    permissions: UpdateTimeEntryCommand.access.permissions,
    run: ({ idempotencyKey, ...input }) =>
      dispatchSingleSyncCommand(
        UpdateTimeEntryCommand,
        UpdateTimeEntryCommand.make(input),
        idempotencyKey ?? IdempotencyKey.make(generateUuid())
      ),
  }),
  listSpends: makeMcpOperation({
    description: "List Spend records in the authorized Workspace.",
    input: NoInput,
    success: Schema.Array(SpendAllocation),
    permissions: ["spend:read", "billing:read"],
    run: () => Effect.flatMap(SpendQueries, (queries) => queries.list),
  }),
  listProjectBurns: makeMcpOperation({
    description:
      "List Project Budget burn summaries in the authorized Workspace.",
    input: NoInput,
    success: Schema.Array(ProjectBurn),
    permissions: ["budget:read", "billing:read", "spend:read"],
    run: () =>
      Effect.flatMap(BudgetQueries, (queries) => queries.listProjectBurns),
  }),
};

/** Each MCP Operation with its OAuth scope, which fails at load when no scope grants its permissions. */
export const mcpOperations = Record.map(
  mcpOperationDefinitions,
  (definition, name) => ({
    ...definition,
    oauthScope: oauthScopeOf(definition.permissions),
    call: (input: Schema.Json) =>
      definition.call(input).pipe(Effect.withSpan(`McpOperation.${name}`)),
  })
);

export type McpOperationName = keyof typeof mcpOperations;

export const mcpOperationNames = Struct.keys(mcpOperations);
