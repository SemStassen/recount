import { Predicate } from "effect";
import { HttpClientError } from "effect/http";
import type { RpcClientError } from "effect/rpc";

export const rpcClientStatus = (
  error: RpcClientError.RpcClientError
): number | undefined => {
  if (
    Predicate.isTagged(error.reason, "HttpError") &&
    error.reason.cause instanceof HttpClientError.StatusCodeError
  ) {
    return error.reason.cause.response.status;
  }

  return undefined;
};

export const isTransportFailure = (
  error: RpcClientError.RpcClientError
): boolean =>
  Predicate.isTagged(error.reason, "HttpError") &&
  error.reason.kind === "TransportError";

export const isRetryableRpcClientError = (
  error: RpcClientError.RpcClientError
): boolean => {
  if (isTransportFailure(error)) {
    return true;
  }

  if (
    Predicate.isTagged(error.reason, "HttpError") &&
    error.reason.kind === "EmptyBodyError"
  ) {
    return true;
  }

  const status = rpcClientStatus(error);

  return status !== undefined && status >= 500;
};
