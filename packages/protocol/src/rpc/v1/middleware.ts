import type { WorkspaceActor } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";
import { RpcMiddleware } from "effect/unstable/rpc";

import type { SessionContext } from "../../context/session-context.ts";
import type { WorkspaceContext } from "../../context/workspace-context.ts";

export const WORKSPACE_ID_HEADER = "x-recount-workspace-id" as const;

export class SessionRpcMiddleware extends RpcMiddleware.Service<
  SessionRpcMiddleware,
  { provides: SessionContext }
>()("@recount/protocol/rpc/v1/SessionRpcMiddleware", {
  error: Schema.Union([
    HttpApiError.Unauthorized,
    HttpApiError.InternalServerError,
  ]),
}) {}

export class WorkspaceExecutionRpcMiddleware extends RpcMiddleware.Service<
  WorkspaceExecutionRpcMiddleware,
  {
    provides: WorkspaceActor;
    requires: WorkspaceContext;
  }
>()("@recount/protocol/rpc/v1/WorkspaceExecutionRpcMiddleware") {}

export class WorkspaceRpcMiddleware extends RpcMiddleware.Service<
  WorkspaceRpcMiddleware,
  {
    provides: WorkspaceContext;
    requires: SessionContext;
  }
>()("@recount/protocol/rpc/v1/WorkspaceRpcMiddleware", {
  error: Schema.Union([
    HttpApiError.BadRequest,
    HttpApiError.Forbidden,
    HttpApiError.InternalServerError,
  ]),
}) {}
