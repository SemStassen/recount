import {
  AuthorizationError,
  IdempotencyConflictError,
  IdempotencyExpiredError,
  IdempotencyKey,
  generateUuid,
} from "@recount/kernel";
import { outdatedDesktopStatus } from "@recount/protocol/rpc/desktop-version";
import { UnknownRejection } from "@recount/protocol/rpc/sync";
import { Cause } from "effect";
import {
  HttpClientError,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";
import { RpcClientError } from "effect/rpc";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { sharedFailureMessage } from "../../src/lib/failure-message.ts";
import { reportUnexpectedFailure } from "../../src/runtime/runtime.ts";

vi.mock(import("../../src/runtime/runtime.ts"), () => ({
  reportUnexpectedFailure: vi.fn<() => void>(),
}));

const rpcClientFailure = (
  kind: HttpClientError.HttpClientErrorSchema["kind"]
) =>
  Cause.fail(
    new RpcClientError.RpcClientError({
      reason: new HttpClientError.HttpClientErrorSchema({ kind }),
    })
  );

describe(sharedFailureMessage, () => {
  beforeEach(() => {
    vi.mocked(reportUnexpectedFailure).mockClear();
  });

  it("reports a failure that only gets the generic text", () => {
    const cause = Cause.die(new Error("Unexpected"));

    expect(sharedFailureMessage(cause)).toBe(
      "Something went wrong. Try again."
    );

    expect(reportUnexpectedFailure).toHaveBeenCalledExactlyOnceWith(cause);
  });

  it("does not report a failure with a shared message", () => {
    sharedFailureMessage(Cause.fail(new AuthorizationError()));

    expect(reportUnexpectedFailure).not.toHaveBeenCalled();
  });

  it("does not report a request that could not reach the server", () => {
    expect(sharedFailureMessage(rpcClientFailure("TransportError"))).toBe(
      "Can't reach Recount. Check your connection and try again."
    );

    expect(reportUnexpectedFailure).not.toHaveBeenCalled();
  });

  it("reports any other RPC client failure", () => {
    const cause = rpcClientFailure("DecodeError");

    expect(sharedFailureMessage(cause)).toBe(
      "Recount is having trouble right now. Try again in a moment."
    );

    expect(reportUnexpectedFailure).toHaveBeenCalledExactlyOnceWith(cause);
  });

  it("reports IdempotencyConflictError and IdempotencyExpiredError as unexpected while returning the unavailable copy", () => {
    const idempotencyKey = IdempotencyKey.make(generateUuid());

    const conflict = Cause.fail(
      new IdempotencyConflictError({ idempotencyKey })
    );

    const expired = Cause.fail(new IdempotencyExpiredError({ idempotencyKey }));

    expect(sharedFailureMessage(conflict)).toBe(
      "Recount is having trouble right now. Try again in a moment."
    );
    expect(sharedFailureMessage(expired)).toBe(
      "Recount is having trouble right now. Try again in a moment."
    );

    expect(reportUnexpectedFailure).toHaveBeenCalledTimes(2);
    expect(reportUnexpectedFailure).toHaveBeenNthCalledWith(1, conflict);
    expect(reportUnexpectedFailure).toHaveBeenNthCalledWith(2, expired);
  });

  it("asks for a newer build when the server refuses this one or rejects with an error it does not know, and does not report either", () => {
    const request = HttpClientRequest.post("http://localhost:3001/rpc");

    const refusedBuild = Cause.fail(
      new RpcClientError.RpcClientError({
        reason: new HttpClientError.HttpClientErrorSchema({
          kind: "StatusCodeError",
          cause: new HttpClientError.StatusCodeError({
            request,
            response: HttpClientResponse.fromWeb(
              request,
              new Response(null, { status: outdatedDesktopStatus })
            ),
          }),
        }),
      })
    );

    const unknownRejection = Cause.fail(
      new UnknownRejection({ tag: "activity/FutureActivityError" })
    );

    expect(sharedFailureMessage(refusedBuild)).toBe(
      "A newer version of Recount is required for this action. Refresh or update the app."
    );
    expect(sharedFailureMessage(unknownRejection)).toBe(
      sharedFailureMessage(refusedBuild)
    );
    expect(reportUnexpectedFailure).not.toHaveBeenCalled();
  });

  it("does not report an interrupt-only failure", () => {
    sharedFailureMessage(Cause.interrupt());

    expect(reportUnexpectedFailure).not.toHaveBeenCalled();
  });
});
