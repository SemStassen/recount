import { WorkspaceBusyError } from "@recount/kernel";
import { Cause, Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { RpcClientError } from "effect/rpc";

import { isRetryableRpcClientError } from "#lib/is-transport-failure.ts";

/**
 * A failure after which the same envelope goes again: its outcome is unknown, or its Workspace was
 * busy. The server answers a replayed envelope without applying it twice.
 */
export const isRetryableCommandFailure = (
  error: Cause.YieldableError
): boolean =>
  Cause.isTimeoutError(error) ||
  Schema.is(WorkspaceBusyError)(error) ||
  Schema.is(HttpApiError.InternalServerError)(error) ||
  (Schema.is(RpcClientError.RpcClientError)(error) &&
    isRetryableRpcClientError(error));
