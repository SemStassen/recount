import { ClockFormat, Weekday } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware } from "./middleware.ts";

const UserPreferences = Schema.Struct({
  weekStartsOn: Weekday,
  clockFormat: ClockFormat,
}).annotate({ identifier: "RpcV1UserPreferences" });

export class UserPreferencesRpcs extends RpcGroup.make(
  Rpc.make("v1/user-preferences/get", {
    payload: Schema.Void,
    success: UserPreferences,
    error: Schema.Union([HttpApiError.InternalServerError]),
  }),
  Rpc.make("v1/user-preferences/update", {
    payload: Schema.Struct({
      weekStartsOn: Schema.optionalKey(Weekday),
      clockFormat: Schema.optionalKey(ClockFormat),
    }),
    success: UserPreferences,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
).middleware(SessionRpcMiddleware) {}
