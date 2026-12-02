import {
  AuthorizationError,
  IdempotencyConflictError,
  IdempotencyExpiredError,
  IdempotencyKey,
  generateUuid,
} from "@recount/kernel";
import { outdatedDesktopStatus } from "@recount/protocol/rpc/desktop-version";
import { UnknownRejection } from "@recount/protocol/rpc/sync";
import { Cause, Exit, Schema } from "effect";
import {
  HttpClientError,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";
import { RpcClientError } from "effect/rpc";
import { describe, expect, it } from "vite-plus/test";

import {
  isUnexpectedFailure,
  isUnhandledFailure,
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

const refusedBuildFailure = () => {
  const request = HttpClientRequest.post("http://localhost:3001/rpc");

  return Cause.fail(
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
};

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

  it("gives IdempotencyConflictError and IdempotencyExpiredError the unavailable copy", () => {
    const idempotencyKey = IdempotencyKey.make(generateUuid());

    expect(
      sharedFailureMessage(
        Cause.fail(new IdempotencyConflictError({ idempotencyKey }))
      )
    ).toBe("Recount is having trouble right now. Try again in a moment.");
    expect(
      sharedFailureMessage(
        Cause.fail(new IdempotencyExpiredError({ idempotencyKey }))
      )
    ).toBe("Recount is having trouble right now. Try again in a moment.");
  });

  it("asks for a newer build when the server refuses this one or rejects with an error it does not know", () => {
    const refusedBuild = refusedBuildFailure();

    const unknownRejection = Cause.fail(
      new UnknownRejection({ tag: "activity/FutureActivityError" })
    );

    expect(sharedFailureMessage(refusedBuild)).toBe(
      "A newer version of Recount is required for this action. Refresh or update the app."
    );
    expect(sharedFailureMessage(unknownRejection)).toBe(
      sharedFailureMessage(refusedBuild)
    );
  });
});

describe(isUnexpectedFailure, () => {
  it("counts a defect", () => {
    expect(isUnexpectedFailure(Cause.die(new Error("Unexpected")))).toBe(true);
  });

  it("counts an RPC client failure other than an unreachable server or outdated build", () => {
    expect(isUnexpectedFailure(rpcClientFailure("DecodeError"))).toBe(true);
    expect(isUnexpectedFailure(rpcClientFailure("TransportError"))).toBe(false);
    expect(isUnexpectedFailure(refusedBuildFailure())).toBe(false);
  });

  it("counts IdempotencyConflictError and IdempotencyExpiredError", () => {
    const idempotencyKey = IdempotencyKey.make(generateUuid());

    expect(
      isUnexpectedFailure(
        Cause.fail(new IdempotencyConflictError({ idempotencyKey }))
      )
    ).toBe(true);
    expect(
      isUnexpectedFailure(
        Cause.fail(new IdempotencyExpiredError({ idempotencyKey }))
      )
    ).toBe(true);
  });

  it("counts a response that does not decode", () => {
    const exit = Schema.decodeUnknownExit(Schema.String)(1);

    expect(Exit.isFailure(exit) && isUnexpectedFailure(exit.cause)).toBe(true);
  });

  it("does not count a failure that the operation declares or an unknown rejection", () => {
    expect(isUnexpectedFailure(Cause.fail(new AuthorizationError()))).toBe(
      false
    );
    expect(
      isUnexpectedFailure(
        Cause.fail(
          new UnknownRejection({ tag: "activity/FutureActivityError" })
        )
      )
    ).toBe(false);
  });

  it("does not count an interruption", () => {
    expect(isUnexpectedFailure(Cause.interrupt())).toBe(false);
  });
});

class CustomDomainError extends Schema.TaggedError<CustomDomainError>()(
  "project/CustomError",
  {}
) {}

describe(isUnhandledFailure, () => {
  it("counts a declared error that has no user message", () => {
    expect(isUnhandledFailure(Cause.fail(new CustomDomainError()))).toBe(true);
  });

  it("does not count a declared error covered by errorMessages or shared messages", () => {
    expect(
      isUnhandledFailure(Cause.fail(new CustomDomainError()), {
        "project/CustomError": "Custom message",
      })
    ).toBe(false);
    expect(isUnhandledFailure(Cause.fail(new AuthorizationError()))).toBe(
      false
    );
    expect(
      isUnhandledFailure(
        Cause.fail(
          new UnknownRejection({ tag: "activity/FutureActivityError" })
        )
      )
    ).toBe(false);
  });

  it("still counts unexpected failures and ignores interruptions", () => {
    expect(isUnhandledFailure(Cause.die(new Error("Unexpected")))).toBe(true);
    expect(isUnhandledFailure(Cause.interrupt())).toBe(false);
  });
});
