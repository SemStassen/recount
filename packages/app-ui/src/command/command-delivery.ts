import { WorkspaceBusyError } from "@recount/kernel";
import { Cause, Duration, Effect, Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import type { AtomRegistry } from "effect/reactivity";
import { RpcClientError } from "effect/rpc";

import { isRetryableRpcClientError } from "#lib/rpc-client-error.ts";
import { retryUnlessDesktopOutdated } from "#runtime/retry-unless-desktop-outdated.ts";

export const pushTimeout = Duration.seconds(10);

/** Imports read external systems in their `prepare`, so a Server-only Command may take longer than a push. */
export const serverOnlyCommandTimeout = Duration.seconds(60);

const isRetryableCommandFailure = (error: Cause.YieldableError): boolean =>
  Cause.isTimeoutError(error) ||
  Schema.is(WorkspaceBusyError)(error) ||
  Schema.is(HttpApiError.InternalServerError)(error) ||
  (Schema.is(RpcClientError.RpcClientError)(error) &&
    isRetryableRpcClientError(error));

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
