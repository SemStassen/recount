import {
  UserPreferences,
  UserPreferencesPatch,
} from "@recount/domain/identity";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware } from "./middleware.ts";

const RpcUserPreferences = UserPreferences.annotate({
  identifier: "RpcUserPreferences",
});

export class UserPreferencesRpcs extends RpcGroup.make(
  Rpc.make("user-preferences/get", {
    payload: Schema.Void,
    success: RpcUserPreferences,
    error: Schema.Union([HttpApiError.InternalServerError]),
  }),
  Rpc.make("user-preferences/update", {
    payload: UserPreferencesPatch,
    success: RpcUserPreferences,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
).middleware(SessionRpcMiddleware) {}
