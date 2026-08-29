import { RpcErrorBoundaryMiddleware } from "./middleware.ts";
import { ProjectRpcs } from "./project.ts";
import { TimeTrackingRpcs } from "./time-tracking.ts";
import { WorkspaceRpcs } from "./workspace.ts";

export { ProjectRpcs } from "./project.ts";
export { TimeTrackingRpcs } from "./time-tracking.ts";
export { WorkspaceRpcs } from "./workspace.ts";

export class AppRpcs extends ProjectRpcs.merge(
  TimeTrackingRpcs,
  WorkspaceRpcs
).middleware(RpcErrorBoundaryMiddleware) {}
