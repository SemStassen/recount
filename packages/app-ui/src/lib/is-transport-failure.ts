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

export const isTransportFailure = ({
  reason,
}: RpcClientError.RpcClientError): boolean =>
  Predicate.isTagged(reason, "HttpError") &&
  (reason.kind === "TransportError" || reason.kind === "EmptyBodyError");

export const isRetryableRpcClientError = (
  error: RpcClientError.RpcClientError
): boolean => {
  if (isTransportFailure(error)) {
    return true;
  }

  const status = rpcClientStatus(error);

  return status !== undefined && status >= 500;
};
