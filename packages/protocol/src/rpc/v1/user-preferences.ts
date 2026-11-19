import {
  UserPreferences,
  UserPreferencesPatch,
} from "@recount/domain/identity";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware } from "./middleware.ts";

const RpcV1UserPreferences = UserPreferences.annotate({
  identifier: "RpcV1UserPreferences",
});

export class UserPreferencesRpcs extends RpcGroup.make(
  Rpc.make("v1/user-preferences/get", {
    payload: Schema.Void,
    success: RpcV1UserPreferences,
    error: Schema.Union([HttpApiError.InternalServerError]),
  }),
  Rpc.make("v1/user-preferences/update", {
    payload: UserPreferencesPatch,
    success: RpcV1UserPreferences,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
).middleware(SessionRpcMiddleware) {}
