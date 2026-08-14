import { Layer } from "effect";

import { SessionRpcMiddlewareLayer } from "./middleware/session.ts";
import { WorkspaceRpcMiddlewareLayer } from "./middleware/workspace.ts";
import { ProjectsRpcHandlersLayer } from "./projects.ts";
import { TimeTrackingRpcHandlersLayer } from "./time-tracking.ts";

/**
 * RPC handlers and middleware implementations. The HTTP protocol, route, and
 * serialization format are selected by the application composition root.
 */
export const BackendRpcServerLayer = Layer.mergeAll(
  ProjectsRpcHandlersLayer,
  TimeTrackingRpcHandlersLayer,
  SessionRpcMiddlewareLayer,
  WorkspaceRpcMiddlewareLayer
);
