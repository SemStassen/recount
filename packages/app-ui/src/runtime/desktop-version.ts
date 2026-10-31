import { outdatedDesktopStatus } from "@recount/protocol/rpc/v1";
import { Predicate } from "effect";
import { HttpClientError } from "effect/http";
import { RpcClientError } from "effect/rpc";

/** The server refused this desktop build because it is below the minimum version. */
export const isDesktopOutdated = (error: { readonly _tag: string }) =>
  error instanceof RpcClientError.RpcClientError &&
  Predicate.isTagged(error.reason, "HttpError") &&
  error.reason.cause instanceof HttpClientError.StatusCodeError &&
  error.reason.cause.response.status === outdatedDesktopStatus;
