import { AppRpcs } from "@recount/rpc/v1";
import { Layer } from "effect";

import { SessionRpcMiddleware } from "./middleware/session";
import { WorkspaceRpcMiddleware } from "./middleware/workspace";

/**
 * Workspace middleware is attached first so Session middleware wraps it and
 * provides SessionContext before Workspace resolution begins.
 */
export const BackendRpcs = AppRpcs.middleware(
  WorkspaceRpcMiddleware
).middleware(SessionRpcMiddleware);

export const BackendRpcMiddlewareLayer = Layer.merge(
  SessionRpcMiddleware.layer,
  WorkspaceRpcMiddleware.layer
);
