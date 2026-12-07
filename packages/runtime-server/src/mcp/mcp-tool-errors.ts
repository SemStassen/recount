import type { ActivityNotFoundError } from "@recount/domain/activity";
import type { ProjectNotFoundError } from "@recount/domain/project";
import type {
  ActivityNotAssignableError,
  ProjectNotAssignableError,
  TimeEntryNotFoundError,
} from "@recount/domain/time-entry";
import type { WorkspaceMemberNotFoundError } from "@recount/domain/workspace-member";
import type {
  AuthorizationError,
  IdempotencyConflictError,
  IdempotencyExpiredError,
  OauthScope,
  TooManyRequestsError,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { Schema } from "effect";

/** Every domain failure an MCP tool or operation can return. One that can fail with another error does not compile. */
export type McpToolDomainError =
  | AuthorizationError
  | TooManyRequestsError
  | WorkspaceAccessDeniedError
  | WorkspaceBusyError
  | IdempotencyConflictError
  | IdempotencyExpiredError
  | TimeEntryNotFoundError
  | ActivityNotFoundError
  | ActivityNotAssignableError
  | ProjectNotFoundError
  | ProjectNotAssignableError
  | WorkspaceMemberNotFoundError;

/** A plain struct, not an Error: the MCP server sends only the `message` of an Error. */
export const McpToolError = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
  hint: Schema.optionalKey(Schema.String),
});

const mcpToolErrors: Record<
  McpToolDomainError["_tag"],
  typeof McpToolError.Type
> = {
  "authorization/AuthorizationError": {
    code: "not_allowed",
    message:
      "Your Workspace Role does not allow this action, or the record belongs to another Workspace Member.",
    hint: "To create a Time Entry, leave workspaceMemberId out to use your own Workspace Member.",
  },
  "auth/WorkspaceAccessDeniedError": {
    code: "workspace_access_denied",
    message: "You are no longer an active Workspace Member of this Workspace.",
  },
  "rate-limits/TooManyRequestsError": {
    code: "rate_limited",
    message: "You sent too many calls in a short time.",
    hint: "Wait one minute, then try again.",
  },
  "workspace/WorkspaceBusyError": {
    code: "workspace_busy",
    message: "The Workspace is busy with another change.",
    hint: "Try again.",
  },
  "idempotency/IdempotencyConflictError": {
    code: "idempotency_key_reused",
    message: "This idempotencyKey belongs to a different write.",
    hint: "Send a new idempotencyKey for a new write. Reuse a key only to retry the same call.",
  },
  "idempotency/IdempotencyExpiredError": {
    code: "idempotency_key_expired",
    message:
      "The result of this idempotencyKey has expired, so a retry with it cannot apply.",
    hint: "Use listTimeEntries to check if the write applied: a created Time Entry is in the list, and an updated one shows the new values. If the write did not apply, send it again with a new idempotencyKey.",
  },
  "time-entry/TimeEntryNotFoundError": {
    code: "time_entry_not_found",
    message: "None of your Time Entries has this timeEntryId.",
    hint: "Use listTimeEntries with a range that contains the Time Entry to find its timeEntryId.",
  },
  "activity/ActivityNotFoundError": {
    code: "activity_not_found",
    message: "No Activity has this activityId.",
    hint: "Use listActivities to find the activityId.",
  },
  "time-entry/ActivityNotAssignableError": {
    code: "activity_archived",
    message: "The Activity is archived, so a Time Entry cannot use it.",
    hint: "Use listActivities to find an Activity that is not archived.",
  },
  "project/ProjectNotFoundError": {
    code: "project_not_found",
    message: "No Project has this projectId.",
    hint: "Use listProjects to find the projectId.",
  },
  "time-entry/ProjectNotAssignableError": {
    code: "project_archived",
    message: "The Project is archived, so a Time Entry cannot use it.",
    hint: "Use listProjects to find a Project that is not archived.",
  },
  "workspace-member/WorkspaceMemberNotFoundError": {
    code: "workspace_member_not_found",
    message: "No Workspace Member has this workspaceMemberId.",
    hint: "Leave workspaceMemberId out to use your own, or use listWorkspaceMembers.",
  },
};

export const toMcpToolError = (error: McpToolDomainError) =>
  mcpToolErrors[error._tag];

export const insufficientScopeToolError = (
  oauthScope: OauthScope
): typeof McpToolError.Type => ({
  code: "insufficient_scope",
  message: `This call needs the ${oauthScope} OAuth scope, which the grant does not include.`,
  hint: `Ask the user to connect again and grant the ${oauthScope} scope. Do not retry before that.`,
});

export const invalidInputToolError = (
  message: string
): typeof McpToolError.Type => ({
  code: "invalid_input",
  message,
  hint: "Use search to read the input type of the MCP Operation.",
});

export const mcpOperationLimitToolError = (
  maxMcpOperationsPerRun: number
): typeof McpToolError.Type => ({
  code: "operation_limit_reached",
  message: `A run calls at most ${maxMcpOperationsPerRun} operations, so the run ended.`,
  hint: "Run the remaining operations in a new execute call.",
});

export const runEndedToolError: typeof McpToolError.Type = {
  code: "run_ended",
  message: "The run ended, so the operation did not run.",
  hint: "Check the operations of the run. Send a write again only with its same idempotencyKey.",
};

export const runTimedOutToolError = (
  maxRunSeconds: number
): typeof McpToolError.Type => ({
  code: "run_timed_out",
  message: `The run stopped after ${maxRunSeconds} seconds.`,
  hint: "Check the operations of the run. Send a write again only with its same idempotencyKey.",
});

export const codeFailedToolError = (
  message: string
): typeof McpToolError.Type => ({
  code: "code_failed",
  message,
  hint: "Read the operations of the run for the code of each failed operation.",
});

export const resultNotJsonToolError: typeof McpToolError.Type = {
  code: "result_not_json",
  message:
    "The code returned a value that JSON cannot hold, such as a BigInt or a cycle.",
  hint: "Return plain objects, arrays, strings, numbers, booleans or null.",
};

export const internalToolError: typeof McpToolError.Type = {
  code: "internal_error",
  message: "The operation failed on the server.",
  hint: "Check with a read if a write applied, then try again.",
};
