import {
  UpdateUserPreferencesCommand,
  UserPreferences,
} from "@recount/domain/identity";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware } from "./middleware.ts";

export class UserPreferencesRpcs extends RpcGroup.make(
  Rpc.make("user-preferences/get", {
    payload: Schema.Void,
    success: UserPreferences,
  }),
  Rpc.make("user-preferences/update", {
    payload: UpdateUserPreferencesCommand.fields.input,
    success: UserPreferences,
    error: Schema.Union(UpdateUserPreferencesCommand.rejections),
  })
).middleware(SessionRpcMiddleware) {}
