import { Predicate } from "effect";
import type { RpcClientError } from "effect/rpc";

export const isTransportFailure = (
  error: RpcClientError.RpcClientError
): boolean =>
  Predicate.isTagged(error.reason, "HttpError") &&
  error.reason.kind === "TransportError";
