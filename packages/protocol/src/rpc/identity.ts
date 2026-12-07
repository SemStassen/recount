import {
  UserPreferences,
  UserPreferencesPatch,
} from "@recount/domain/identity";
import { WorkspaceAccessDeniedError, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware } from "./middleware.ts";

export class IdentityRpcs extends RpcGroup.make(
  Rpc.make("identity/get-user-preferences", {
    payload: Schema.Void,
    success: UserPreferences,
  }),
  Rpc.make("identity/update-user-preferences", {
    payload: Schema.Struct({ patch: UserPreferencesPatch }),
    success: UserPreferences,
  }),
  Rpc.make("identity/set-last-active-workspace", {
    payload: Schema.Struct({ workspaceId: WorkspaceId }),
    success: Schema.Void,
    error: WorkspaceAccessDeniedError,
  })
).middleware(SessionRpcMiddleware) {}
