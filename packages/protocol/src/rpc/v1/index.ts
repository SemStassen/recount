import { ActivityRpcs } from "./activity.ts";
import { BillingRpcs } from "./billing.ts";
import { BudgetRpcs } from "./budget.ts";
import { ClientRpcs } from "./client.ts";
import { FileRpcs } from "./file.ts";
import { ImportRpcs } from "./import.ts";
import { IntegrationRpcs } from "./integration.ts";
import { RpcErrorBoundaryMiddleware } from "./middleware.ts";
import { ProjectRpcs } from "./project.ts";
import { SpendRpcs } from "./spend.ts";
import { SupportRpcs } from "./support.ts";
import { SyncRpcs } from "./sync.ts";
import { TimeEntryRpcs } from "./time-entry.ts";
import { UserPreferencesRpcs } from "./user-preferences.ts";
import { WorkspaceInvitationManagementRpcs } from "./workspace-invitation-management.ts";
import { WorkspaceInvitationPublicRpcs } from "./workspace-invitation-public.ts";
import { WorkspaceInvitationRecipientRpcs } from "./workspace-invitation-recipient.ts";
import { WorkspaceMemberRpcs } from "./workspace-member.ts";
import { WorkspaceRpcs } from "./workspace.ts";

export { ActivityRpcs } from "./activity.ts";

export { BillingRpcs } from "./billing.ts";

export {
  DesktopVersion,
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "./desktop-version.ts";

export { ClientRpcs } from "./client.ts";

export { FileRpcs } from "./file.ts";

export {
  ImportResult,
  ClientImport,
  ImportPreview,
  ExternalScope,
  ImportSourceCredentials,
  IntegrationImportResult,
  ImportRpcs,
  ExternalScopeListCredentials,
} from "./import.ts";

export type { ImportSelection } from "./import.ts";

export {
  IntegrationCredentials,
  IntegrationRpcs,
  IntegrationSummary,
} from "./integration.ts";

export { ProjectRpcs } from "./project.ts";

export { BudgetRpcs } from "./budget.ts";

export { SpendRpcs } from "./spend.ts";

export { SupportRpcs } from "./support.ts";

export { CommandOutcome, SyncRpcs } from "./sync.ts";

export { TimeEntryRpcs } from "./time-entry.ts";

export { UserPreferencesRpcs } from "./user-preferences.ts";

export { WorkspaceRpcs } from "./workspace.ts";

export { WorkspaceMemberRpcs } from "./workspace-member.ts";

export { WorkspaceInvitationManagementRpcs } from "./workspace-invitation-management.ts";

export { WorkspaceInvitationPublicRpcs } from "./workspace-invitation-public.ts";

export { WorkspaceInvitationRecipientRpcs } from "./workspace-invitation-recipient.ts";

export class AppRpcs extends ClientRpcs.merge(
  ActivityRpcs,
  FileRpcs,
  BillingRpcs,
  ProjectRpcs,
  BudgetRpcs,
  SpendRpcs,
  ImportRpcs,
  IntegrationRpcs,
  SupportRpcs,
  SyncRpcs,
  TimeEntryRpcs,
  UserPreferencesRpcs,
  WorkspaceRpcs,
  WorkspaceMemberRpcs,
  WorkspaceInvitationManagementRpcs,
  WorkspaceInvitationPublicRpcs,
  WorkspaceInvitationRecipientRpcs
).middleware(RpcErrorBoundaryMiddleware) {}
