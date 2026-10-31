import type { UserActor, WorkspaceActor } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { RpcMiddleware } from "effect/rpc";

import { ClientOutdatedError } from "./errors.ts";

/** Refuses a desktop build whose version is below the server's minimum. */
export class DesktopVersionRpcMiddleware extends RpcMiddleware.Service<DesktopVersionRpcMiddleware>()(
  "@recount/protocol/rpc/v1/DesktopVersionRpcMiddleware",
  { error: ClientOutdatedError }
) {}

export class RpcErrorBoundaryMiddleware extends RpcMiddleware.Service<RpcErrorBoundaryMiddleware>()(
  "@recount/protocol/rpc/v1/RpcErrorBoundaryMiddleware",
  { error: HttpApiError.InternalServerError }
) {}

export class SessionRpcMiddleware extends RpcMiddleware.Service<
  SessionRpcMiddleware,
  { provides: UserActor }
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
    requires: UserActor;
  }
>()("@recount/protocol/rpc/v1/WorkspaceRpcMiddleware", {
  error: Schema.Union([
    HttpApiError.BadRequest,
    HttpApiError.Forbidden,
    HttpApiError.InternalServerError,
  ]),
}) {}
