import { WorkspaceBusyError } from "@recount/kernel";
import { Cause, Duration, Effect, Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import type { AtomRegistry } from "effect/reactivity";
import { RpcClientError } from "effect/rpc";

import { isRetryableRpcClientError } from "#lib/is-transport-failure.ts";
import { retryUnlessDesktopOutdated } from "#runtime/retry-unless-desktop-outdated.ts";

export const pushTimeout = Duration.seconds(10);

/** Imports read external systems in their `prepare`, so an Action may take longer than a push. */
export const actionTimeout = Duration.seconds(60);

// The server answers a replayed envelope without applying it twice.
const isRetryableCommandFailure = (error: Cause.YieldableError): boolean =>
  Cause.isTimeoutError(error) ||
  Schema.is(WorkspaceBusyError)(error) ||
  Schema.is(HttpApiError.InternalServerError)(error) ||
  (Schema.is(RpcClientError.RpcClientError)(error) &&
    isRetryableRpcClientError(error));

/**
 * Sends the same envelope again, up to three more times, while its outcome is unknown or its
 * Workspace is busy, then fails with the last failure. Each attempt that takes longer than
 * `timeout` counts as unknown.
 */
export const deliverUntilKnown = <A, E extends Cause.YieldableError>(
  delivery: Effect.Effect<A, E>,
  {
    timeout,
    atomRegistry,
  }: {
    readonly timeout: Duration.Input;
    readonly atomRegistry: AtomRegistry.AtomRegistry;
  }
): Effect.Effect<A, E | Cause.TimeoutError> =>
  retryUnlessDesktopOutdated(delivery.pipe(Effect.timeout(timeout)), {
    isRetryable: isRetryableCommandFailure,
    atomRegistry,
  });
