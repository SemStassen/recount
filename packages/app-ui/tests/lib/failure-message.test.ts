import { AuthorizationError } from "@recount/kernel";
import { Cause } from "effect";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { sharedFailureMessage } from "../../src/lib/failure-message.ts";
import { logUnexpectedFailure } from "../../src/runtime/runtime.ts";

vi.mock(import("../../src/runtime/runtime.ts"), () => ({
  logUnexpectedFailure: vi.fn<() => void>(),
}));

describe(sharedFailureMessage, () => {
  beforeEach(() => {
    vi.mocked(logUnexpectedFailure).mockClear();
  });

  it("logs a failure that only gets the generic text, once per failure", () => {
    const cause = Cause.die(new Error("Unexpected"));

    expect(sharedFailureMessage(cause)).toBe(
      "Something went wrong. Try again."
    );

    sharedFailureMessage(cause);

    expect(logUnexpectedFailure).toHaveBeenCalledExactlyOnceWith(cause);
  });

  it("does not log a failure with a shared message", () => {
    sharedFailureMessage(Cause.fail(new AuthorizationError()));

    expect(logUnexpectedFailure).not.toHaveBeenCalled();
  });
});
