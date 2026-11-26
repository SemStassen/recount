import { AuthorizationError, CommandId, generateUuid } from "@recount/kernel";
import { Cause } from "effect";
import { HttpClientError } from "effect/http";
import { RpcClientError } from "effect/rpc";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { sharedFailureMessage } from "../../src/lib/failure-message.ts";
import { reportUnexpectedFailure } from "../../src/runtime/runtime.ts";
import { CommandConflictError } from "../../src/sync/command-conflict-error.ts";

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

  it("reports CommandConflictError as unexpected while returning the unavailable copy", () => {
    const cause = Cause.fail(
      new CommandConflictError({ commandId: CommandId.make(generateUuid()) })
    );

    expect(sharedFailureMessage(cause)).toBe(
      "Recount is having trouble right now. Try again in a moment."
    );

    expect(reportUnexpectedFailure).toHaveBeenCalledExactlyOnceWith(cause);
  });

  it("does not report an interrupt-only failure", () => {
    sharedFailureMessage(Cause.interrupt());

    expect(reportUnexpectedFailure).not.toHaveBeenCalled();
  });
});
