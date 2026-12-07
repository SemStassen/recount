import {
  AuthorizationError,
  WorkspaceAccessDeniedError,
} from "@recount/kernel";
import type { UserActor, WorkspaceActor } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { RpcMiddleware } from "effect/rpc";

export class RpcErrorBoundaryMiddleware extends RpcMiddleware.Service<RpcErrorBoundaryMiddleware>()(
  "@recount/protocol/RpcErrorBoundaryMiddleware",
  { error: HttpApiError.InternalServerError }
) {}

export class SessionRpcMiddleware extends RpcMiddleware.Service<
  SessionRpcMiddleware,
  { provides: UserActor }
>()("@recount/protocol/SessionRpcMiddleware", {
  error: HttpApiError.Unauthorized,
}) {}

export class WorkspaceRpcMiddleware extends RpcMiddleware.Service<
  WorkspaceRpcMiddleware,
  { provides: WorkspaceActor }
>()("@recount/protocol/WorkspaceRpcMiddleware", {
  error: Schema.Union([
    HttpApiError.Unauthorized,
    HttpApiError.BadRequest,
    WorkspaceAccessDeniedError,
  ]),
}) {}

/** Authenticates an OAuth access token on the server's `mcp` door. It refuses what the grant table does not list before a handler runs. */
export class OauthGrantRpcMiddleware extends RpcMiddleware.Service<
  OauthGrantRpcMiddleware,
  { provides: WorkspaceActor }
>()("@recount/protocol/OauthGrantRpcMiddleware", {
  error: Schema.Union([
    HttpApiError.Unauthorized,
    WorkspaceAccessDeniedError,
    AuthorizationError,
  ]),
}) {}
