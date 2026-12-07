import type {
  ActivityInUseError,
  ActivityNotFoundError,
} from "@recount/domain/activity";
import type {
  ClientInUseError,
  ClientNotFoundError,
} from "@recount/domain/client";
import type {
  ClientNotAssignableError,
  ProjectInUseError,
  ProjectNotFoundError,
} from "@recount/domain/project";
import type { SpendNotFoundError } from "@recount/domain/spend";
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
  TooManyRequestsError,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { Schema } from "effect";

/** Every domain failure an MCP tool can return. A tool that fails with another error does not compile. */
export type McpToolDomainError =
  | AuthorizationError
  | TooManyRequestsError
  | WorkspaceAccessDeniedError
  | WorkspaceBusyError
  | IdempotencyConflictError
  | IdempotencyExpiredError
  | ActivityNotFoundError
  | ActivityInUseError
  | ClientNotFoundError
  | ClientInUseError
  | ClientNotAssignableError
  | ProjectNotFoundError
  | ProjectInUseError
  | SpendNotFoundError
  | TimeEntryNotFoundError
  | ActivityNotAssignableError
  | ProjectNotAssignableError
  | WorkspaceMemberNotFoundError;

/** Plain struct rather than an Error: MCP serializes only the message of an Error. */
export const McpToolError = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
  hint: Schema.optionalKey(Schema.String),
});

export type McpToolError = typeof McpToolError.Type;

const mcpToolErrors: Record<McpToolDomainError["_tag"], McpToolError> = {
  "authorization/AuthorizationError": {
    code: "not_allowed",
    message:
      "Your Workspace Role or OAuth grant does not allow this action, or the record belongs to another Workspace Member.",
    hint: "For a Time Entry, omit workspaceMemberId to act on your own entries.",
  },
  "auth/WorkspaceAccessDeniedError": {
    code: "workspace_access_denied",
    message: "You are no longer an active Workspace Member of this Workspace.",
  },
  "rate-limits/TooManyRequestsError": {
    code: "rate_limited",
    message: "You sent too many MCP calls in a short time.",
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
    hint: "Use a new UUIDv7 idempotencyKey for a new write. Reuse a key only to retry the same call.",
  },
  "idempotency/IdempotencyExpiredError": {
    code: "idempotency_key_expired",
    message:
      "The stored result for this idempotencyKey has expired, so a retry with it cannot apply.",
    hint: "Read the current records to check whether the write applied. If it did not, retry with a new idempotencyKey.",
  },
  "activity/ActivityNotFoundError": {
    code: "activity_not_found",
    message: "No Activity has this activityId.",
    hint: "Use list_activities to find a valid activityId.",
  },
  "activity/ActivityInUseError": {
    code: "activity_in_use",
    message: "The Activity is used by Time Entries and cannot be deleted.",
    hint: "Use archive_activity instead.",
  },
  "client/ClientNotFoundError": {
    code: "client_not_found",
    message: "No Client has this clientId.",
    hint: "Use list_clients to find a valid clientId.",
  },
  "client/ClientInUseError": {
    code: "client_in_use",
    message: "The Client is used by Projects and cannot be deleted.",
    hint: "Use archive_client instead.",
  },
  "project/ClientNotAssignableError": {
    code: "client_archived",
    message: "The Client is archived, so a Project cannot be assigned to it.",
    hint: "Use list_clients to find an unarchived Client.",
  },
  "project/ProjectNotFoundError": {
    code: "project_not_found",
    message: "No Project has this projectId.",
    hint: "Use list_projects to find a valid projectId.",
  },
  "project/ProjectInUseError": {
    code: "project_in_use",
    message:
      "The Project is referenced by Time Entries or Spend and cannot be deleted.",
    hint: "Use archive_project instead.",
  },
  "spend/SpendNotFoundError": {
    code: "spend_not_found",
    message: "No Spend has this spendId.",
    hint: "Use list_spends to find a valid spendId.",
  },
  "time-entry/TimeEntryNotFoundError": {
    code: "time_entry_not_found",
    message: "No accessible Time Entry has this timeEntryId.",
    hint: "Use list_time_entries with a range covering the entry to find its timeEntryId.",
  },
  "time-entry/ActivityNotAssignableError": {
    code: "activity_archived",
    message: "The Activity is archived, so a Time Entry cannot use it.",
    hint: "Use list_activities to find an unarchived Activity.",
  },
  "time-entry/ProjectNotAssignableError": {
    code: "project_archived",
    message: "The Project is archived, so a Time Entry cannot use it.",
    hint: "Use list_projects to find an unarchived Project.",
  },
  "workspace-member/WorkspaceMemberNotFoundError": {
    code: "workspace_member_not_found",
    message: "No Workspace Member has this workspaceMemberId.",
    hint: "Omit workspaceMemberId to use your own, or call list_workspace_members.",
  },
};

export const toMcpToolError = (error: McpToolDomainError): McpToolError =>
  mcpToolErrors[error._tag];

export const internalToolError: McpToolError = {
  code: "internal_error",
  message: "The operation failed on the server.",
  hint: "Read the current state to check whether a write applied, then try again.",
};
