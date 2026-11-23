import { AuthorizationError } from "@recount/kernel";
import { Cause, Exit, Schema } from "effect";
import { HttpClientError } from "effect/http";
import { RpcClientError } from "effect/rpc";
import { describe, expect, it } from "vite-plus/test";

import {
  isUnexpectedFailure,
  sharedFailureMessage,
} from "../../src/lib/failure-message.ts";

const rpcClientFailure = (
  kind: HttpClientError.HttpClientErrorSchema["kind"]
) =>
  Cause.fail(
    new RpcClientError.RpcClientError({
      reason: new HttpClientError.HttpClientErrorSchema({ kind }),
    })
  );

describe(sharedFailureMessage, () => {
  it("gives a defect the generic text", () => {
    expect(sharedFailureMessage(Cause.die(new Error("Unexpected")))).toBe(
      "Something went wrong. Try again."
    );
  });

  it("gives a request that could not reach the server the offline text", () => {
    expect(sharedFailureMessage(rpcClientFailure("TransportError"))).toBe(
      "Can't reach Recount. Check your connection and try again."
    );
  });

  it("gives any other RPC client failure the unavailable text", () => {
    expect(sharedFailureMessage(rpcClientFailure("DecodeError"))).toBe(
      "Recount is having trouble right now. Try again in a moment."
    );
  });
});

describe(isUnexpectedFailure, () => {
  it("counts a defect", () => {
    expect(isUnexpectedFailure(Cause.die(new Error("Unexpected")))).toBe(true);
  });

  it("counts an RPC client failure other than an unreachable server", () => {
    expect(isUnexpectedFailure(rpcClientFailure("DecodeError"))).toBe(true);
    expect(isUnexpectedFailure(rpcClientFailure("TransportError"))).toBe(false);
  });

  it("counts a response that does not decode", () => {
    const exit = Schema.decodeUnknownExit(Schema.String)(1);

    expect(Exit.isFailure(exit) && isUnexpectedFailure(exit.cause)).toBe(true);
  });

  it("does not count a failure that the operation declares", () => {
    expect(isUnexpectedFailure(Cause.fail(new AuthorizationError()))).toBe(
      false
    );
  });

  it("does not count an interruption", () => {
    expect(isUnexpectedFailure(Cause.interrupt())).toBe(false);
  });
});
