import { AuthorizationError } from "@recount/kernel";
import { Cause, Effect } from "effect";
import { HttpClientError } from "effect/http";
import { RpcClientError } from "effect/rpc";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { sharedFailureMessage } from "../../src/lib/failure-message.ts";
import { BetterAuthClient } from "../../src/runtime/better-auth-client.ts";
import { reportUnexpectedFailure } from "../../src/runtime/runtime.ts";

vi.mock(import("../../src/runtime/runtime.ts"), () => ({
  reportUnexpectedFailure: vi.fn<() => void>(),
}));

vi.mock(import("../../src/env.ts"), () => ({
  env: { VITE_BACKEND_URL: "http://localhost:3001" },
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

  afterEach(() => vi.unstubAllGlobals());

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

  it("does not report a Better Auth request that could not reach the server", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch"))
    );

    const cause = await Effect.gen(function* () {
      const betterAuthClient = yield* BetterAuthClient;

      return yield* betterAuthClient.use(
        async (client) => await client.getSession()
      );
    }).pipe(
      Effect.provide(BetterAuthClient.layer),
      Effect.sandbox,
      Effect.flip,
      Effect.runPromise
    );

    expect(sharedFailureMessage(cause)).toBe(
      "Can't reach Recount. Check your connection and try again."
    );

    expect(reportUnexpectedFailure).not.toHaveBeenCalled();
  });
});
