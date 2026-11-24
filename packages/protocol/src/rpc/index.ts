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
