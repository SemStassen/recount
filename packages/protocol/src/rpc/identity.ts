import {
  UpdateUserPreferencesCommand,
  UserPreferences,
} from "@recount/domain/identity";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { userCommandRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware } from "./middleware.ts";

export class IdentityRpcs extends RpcGroup.make(
  Rpc.make("identity/get-user-preferences", {
    payload: Schema.Void,
    success: UserPreferences,
  }),
  userCommandRpc(UpdateUserPreferencesCommand)
).middleware(SessionRpcMiddleware) {}
