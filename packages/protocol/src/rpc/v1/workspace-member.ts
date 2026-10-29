import {
  FileId,
  HttpUrlString,
  UserId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const WorkspaceMember = Schema.Struct({
  id: WorkspaceMemberId,
  userId: UserId,
  role: WorkspaceRole,
  username: Schema.String,
  avatarFileId: Schema.NullOr(FileId),
  avatarUrl: Schema.NullOr(HttpUrlString),
  createdAt: Schema.DateTimeUtc,
}).annotate({ identifier: "RpcV1WorkspaceMember" });

export class WorkspaceMemberRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace-member/get-self", {
    payload: Schema.Void,
    success: WorkspaceMember,
    error: Schema.Union([
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-member/list", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceMember),
    error: HttpApiError.InternalServerError,
  }),
  Rpc.make("v1/workspace-member/update-self", {
    payload: Schema.Struct({
      username: Schema.optionalKey(Schema.String),
      avatarFileId: Schema.optionalKey(Schema.NullOr(FileId)),
    }),
    success: Schema.Struct({
      id: WorkspaceMemberId,
      userId: UserId,
      role: WorkspaceRole,
      username: Schema.String,
      avatarFileId: Schema.NullOr(FileId),
      avatarUrl: Schema.NullOr(HttpUrlString),
    }),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
