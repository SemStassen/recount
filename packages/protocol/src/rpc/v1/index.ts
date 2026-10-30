import { ActivityRpcs } from "./activity.ts";
import { BillingRpcs } from "./billing.ts";
import { ClientRpcs } from "./client.ts";
import { FileRpcs } from "./file.ts";
import { IntegrationRpcs } from "./integration.ts";
import {
  ProtocolRevisionRpcMiddleware,
  RpcErrorBoundaryMiddleware,
} from "./middleware.ts";
import { ProjectRpcs } from "./project.ts";
import { SupportRpcs } from "./support.ts";
import { SyncRpcs } from "./sync.ts";
import { TimeTrackingRpcs } from "./time-tracking.ts";
import { UserPreferencesRpcs } from "./user-preferences.ts";
import { WorkspaceInvitationManagementRpcs } from "./workspace-invitation-management.ts";
import { WorkspaceInvitationPublicRpcs } from "./workspace-invitation-public.ts";
import { WorkspaceInvitationRecipientRpcs } from "./workspace-invitation-recipient.ts";
import { WorkspaceMemberRpcs } from "./workspace-member.ts";
import { WorkspaceRpcs } from "./workspace.ts";

export { ActivityRpcs } from "./activity.ts";

export { BillingRpcs } from "./billing.ts";

export {
  minimumProtocolRevision,
  protocolRevision,
  protocolRevisionHeader,
  ProtocolRevision,
} from "./compatibility.ts";

export { ClientRpcs } from "./client.ts";

export { FileRpcs } from "./file.ts";

export {
  ImportResult,
  ClientImport,
  ImportPreview,
  ImportProjectsResult,
  IntegrationProvider,
  IntegrationRpcs,
  IntegrationSummary,
} from "./integration.ts";

export { ProjectRpcs } from "./project.ts";

export { SupportRpcs } from "./support.ts";

export { CommandOutcome, SyncRpcs } from "./sync.ts";

export { TimeTrackingRpcs } from "./time-tracking.ts";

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
  IntegrationRpcs,
  SupportRpcs,
  SyncRpcs,
  TimeTrackingRpcs,
  UserPreferencesRpcs,
  WorkspaceRpcs,
  WorkspaceMemberRpcs,
  WorkspaceInvitationManagementRpcs,
  WorkspaceInvitationPublicRpcs,
  WorkspaceInvitationRecipientRpcs
)
  .middleware(RpcErrorBoundaryMiddleware)
  .middleware(ProtocolRevisionRpcMiddleware) {}
