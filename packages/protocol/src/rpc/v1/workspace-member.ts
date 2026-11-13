import {
  EmailAddress,
  HttpUrlString,
  UserId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const WorkspaceRole = Schema.Literals(["owner", "admin", "member"]);

const WorkspaceMemberFields = Schema.Struct({
  id: WorkspaceMemberId,
  username: Schema.String,
  avatarUrl: Schema.NullOr(HttpUrlString),
  createdAt: Schema.DateTimeUtc,
});

const ActiveWorkspaceMember = Schema.Struct({
  status: Schema.Literal("active"),
  ...WorkspaceMemberFields.fields,
  userId: UserId,
  role: WorkspaceRole,
}).annotate({ identifier: "RpcV1ActiveWorkspaceMember" });

const InactiveWorkspaceMember = Schema.Struct({
  status: Schema.Literal("inactive"),
  ...WorkspaceMemberFields.fields,
  userId: Schema.NullOr(UserId),
  emails: Schema.Array(EmailAddress),
}).annotate({ identifier: "RpcV1InactiveWorkspaceMember" });

const WorkspaceMember = Schema.Union([
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
]).annotate({ identifier: "RpcV1WorkspaceMember" });

export class WorkspaceMemberRpcs extends RpcGroup.make(
  Rpc.make("v1/workspace-member/get-self", {
    payload: Schema.Void,
    success: ActiveWorkspaceMember,
    error: Schema.Union([
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/workspace-member/list", {
    payload: Schema.Void,
    success: Schema.Array(WorkspaceMember),
    error: HttpApiError.InternalServerError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
