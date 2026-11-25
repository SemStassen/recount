import {
  UpdateUserPreferencesCommand,
  UserPreferences,
} from "@recount/domain/identity";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { commandRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware } from "./middleware.ts";

export class UserPreferencesRpcs extends RpcGroup.make(
  Rpc.make("user-preferences/get", {
    payload: Schema.Void,
    success: UserPreferences,
  }),
  commandRpc(UpdateUserPreferencesCommand, UserPreferences)
).middleware(SessionRpcMiddleware) {}
