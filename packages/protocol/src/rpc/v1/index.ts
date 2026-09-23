import { ClientRpcs } from "./client.ts";
import { IntegrationRpcs } from "./integration.ts";
import { RpcErrorBoundaryMiddleware } from "./middleware.ts";
import { ProjectRpcs } from "./project.ts";
import { TimeTrackingRpcs } from "./time-tracking.ts";
import { WorkspaceRpcs } from "./workspace.ts";

export { ClientRpcs } from "./client.ts";

export { IntegrationRpcs } from "./integration.ts";

export { ProjectRpcs } from "./project.ts";

export { TimeTrackingRpcs } from "./time-tracking.ts";

export { WorkspaceRpcs } from "./workspace.ts";

export class AppRpcs extends ClientRpcs.merge(
  ProjectRpcs,
  IntegrationRpcs,
  TimeTrackingRpcs,
  WorkspaceRpcs
).middleware(RpcErrorBoundaryMiddleware) {}
