import { Schema } from "effect";
import { RpcMiddleware } from "effect/unstable/rpc";

import type { SessionContext } from "../../context/session-context.ts";
import type { WorkspaceContext } from "../../context/workspace-context.ts";
import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  UnauthorizedError,
} from "./errors.ts";

export const WORKSPACE_ID_HEADER = "x-recount-workspace-id" as const;

export class SessionRpcMiddleware extends RpcMiddleware.Service<
  SessionRpcMiddleware,
  { provides: SessionContext }
>()("@recount/protocol/rpc/v1/SessionRpcMiddleware", {
  error: Schema.Union([UnauthorizedError, InternalServerError]),
}) {}

export class WorkspaceRpcMiddleware extends RpcMiddleware.Service<
  WorkspaceRpcMiddleware,
  {
    provides: WorkspaceContext;
    requires: SessionContext;
  }
>()("@recount/protocol/rpc/v1/WorkspaceRpcMiddleware", {
  error: Schema.Union([BadRequestError, ForbiddenError, InternalServerError]),
}) {}
