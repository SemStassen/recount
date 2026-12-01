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
}: RpcClientError.RpcClientError): boolean => {
  if (Predicate.isTagged(reason, "HttpError")) {
    return reason.kind === "TransportError" || reason.kind === "EmptyBodyError";
  }

  // Effect's RpcClient HTTP protocol reports empty/truncated HTTP 200 exchanges as RpcClientDefect with these exact messages; covered by end-to-end HTTP tests in command-client.test.ts.
  if (Predicate.isTagged(reason, "RpcClientDefect")) {
    return (
      reason.message === "Received empty HTTP response from RPC server" ||
      reason.message === "HTTP response ended before RPC request completed"
    );
  }

  return false;
};

export const isRetryableRpcClientError = (
  error: RpcClientError.RpcClientError
): boolean => {
  if (isTransportFailure(error)) {
    return true;
  }

  const status = rpcClientStatus(error);

  return status !== undefined && status >= 500;
};
