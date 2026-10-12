import { ActivityRpcs } from "./activity.ts";
import { ClientRpcs } from "./client.ts";
import { IntegrationRpcs } from "./integration.ts";
import { RpcErrorBoundaryMiddleware } from "./middleware.ts";
import { ProjectRpcs } from "./project.ts";
import { TimeTrackingRpcs } from "./time-tracking.ts";
import {
  WorkspaceInvitationManagementRpcs,
  WorkspaceInvitationRecipientRpcs,
} from "./workspace-invitation.ts";
import { WorkspaceMemberRpcs } from "./workspace-member.ts";
import { WorkspaceRpcs } from "./workspace.ts";

export { ActivityRpcs } from "./activity.ts";

export { ClientRpcs } from "./client.ts";

export {
  IntegrationRpcs,
  IntegrationSummary,
  ImportProjectsResult,
} from "./integration.ts";

export { ProjectRpcs } from "./project.ts";

export { TimeTrackingRpcs } from "./time-tracking.ts";

export { WorkspaceRpcs } from "./workspace.ts";

export { WorkspaceMemberRpcs } from "./workspace-member.ts";

export {
  WorkspaceInvitationManagementRpcs,
  WorkspaceInvitationRecipientRpcs,
} from "./workspace-invitation.ts";

export class AppRpcs extends ClientRpcs.merge(
  ActivityRpcs,
  ProjectRpcs,
  IntegrationRpcs,
  TimeTrackingRpcs,
  WorkspaceRpcs,
  WorkspaceMemberRpcs,
  WorkspaceInvitationManagementRpcs,
  WorkspaceInvitationRecipientRpcs
).middleware(RpcErrorBoundaryMiddleware) {}
