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
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { Schema } from "effect";

/** Every domain failure an MCP tool can return. A tool that can fail with another error does not compile. */
export type McpToolDomainError =
  | AuthorizationError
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
    message: "You may not create a Time Entry for another Workspace Member.",
    hint: "Leave workspaceMemberId out to use your own Workspace Member.",
  },
  "auth/WorkspaceAccessDeniedError": {
    code: "workspace_access_denied",
    message: "You are no longer an active Workspace Member of this Workspace.",
  },
  "workspace/WorkspaceBusyError": {
    code: "workspace_busy",
    message: "The Workspace is busy with another change.",
    hint: "Call the tool again.",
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
    hint: "Call list_time_entries to check if the write applied: a created Time Entry is in the list, and an updated one shows the new values. If the write did not apply, send it again with a new idempotencyKey.",
  },
  "time-entry/TimeEntryNotFoundError": {
    code: "time_entry_not_found",
    message: "None of your Time Entries has this timeEntryId.",
    hint: "Call list_time_entries with a range that contains the Time Entry to find its timeEntryId.",
  },
  "activity/ActivityNotFoundError": {
    code: "activity_not_found",
    message: "No Activity has this activityId.",
    hint: "Call list_activities to find the activityId.",
  },
  "time-entry/ActivityNotAssignableError": {
    code: "activity_archived",
    message: "The Activity is archived, so a Time Entry cannot use it.",
    hint: "Call list_activities and use an Activity that is not archived.",
  },
  "project/ProjectNotFoundError": {
    code: "project_not_found",
    message: "No Project has this projectId.",
    hint: "Call list_projects to find the projectId.",
  },
  "time-entry/ProjectNotAssignableError": {
    code: "project_archived",
    message: "The Project is archived, so a Time Entry cannot use it.",
    hint: "Call list_projects and use a Project that is not archived.",
  },
  "workspace-member/WorkspaceMemberNotFoundError": {
    code: "workspace_member_not_found",
    message: "No Workspace Member has this workspaceMemberId.",
    hint: "Leave workspaceMemberId out to use your own, or call list_workspace_members.",
  },
};

export const toMcpToolError = (error: McpToolDomainError) =>
  mcpToolErrors[error._tag];
