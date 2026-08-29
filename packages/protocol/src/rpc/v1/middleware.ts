import type { SessionActor, WorkspaceActor } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";
import { RpcMiddleware } from "effect/unstable/rpc";

export const WORKSPACE_ID_HEADER = "x-recount-workspace-id" as const;

export class RpcErrorBoundaryMiddleware extends RpcMiddleware.Service<RpcErrorBoundaryMiddleware>()(
  "@recount/protocol/rpc/v1/RpcErrorBoundaryMiddleware",
  { error: HttpApiError.InternalServerError }
) {}

export class SessionRpcMiddleware extends RpcMiddleware.Service<
  SessionRpcMiddleware,
  { provides: SessionActor }
>()("@recount/protocol/rpc/v1/SessionRpcMiddleware", {
  error: Schema.Union([
    HttpApiError.Unauthorized,
    HttpApiError.InternalServerError,
  ]),
}) {}

export class WorkspaceRpcMiddleware extends RpcMiddleware.Service<
  WorkspaceRpcMiddleware,
  {
    provides: WorkspaceActor;
    requires: SessionActor;
  }
>()("@recount/protocol/rpc/v1/WorkspaceRpcMiddleware", {
  error: Schema.Union([
    HttpApiError.BadRequest,
    HttpApiError.Forbidden,
    HttpApiError.InternalServerError,
  ]),
}) {}
