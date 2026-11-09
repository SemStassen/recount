import { AuthorizationError } from "@recount/kernel";
import { Cause } from "effect";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { sharedFailureMessage } from "../../src/lib/failure-message.ts";
import { reportUnexpectedFailure } from "../../src/runtime/runtime.ts";

vi.mock(import("../../src/runtime/runtime.ts"), () => ({
  reportUnexpectedFailure: vi.fn<() => void>(),
}));

describe(sharedFailureMessage, () => {
  beforeEach(() => {
    vi.mocked(reportUnexpectedFailure).mockClear();
  });

  it("reports a failure that only gets the generic text, once per failure", () => {
    const cause = Cause.die(new Error("Unexpected"));

    expect(sharedFailureMessage(cause)).toBe(
      "Something went wrong. Try again."
    );

    sharedFailureMessage(cause);

    expect(reportUnexpectedFailure).toHaveBeenCalledExactlyOnceWith(cause);
  });

  it("does not report a failure with a shared message", () => {
    sharedFailureMessage(Cause.fail(new AuthorizationError()));

    expect(reportUnexpectedFailure).not.toHaveBeenCalled();
  });
});
