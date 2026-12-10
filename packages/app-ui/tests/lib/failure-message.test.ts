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
  sharedFailureMessage,
  shouldReportFailure,
} from "../../src/lib/failure-message.ts";
import { AuthClientError } from "../../src/runtime/auth-client.ts";

const rpcClientFailure = (
  kind: HttpClientError.HttpClientErrorSchema["kind"]
) =>
  Cause.fail(
    new RpcClientError.RpcClientError({
      reason: new HttpClientError.HttpClientErrorSchema({ kind }),
    })
  );

const rpcClientStatusFailure = (status: number) => {
  const request = HttpClientRequest.post("http://localhost:3001/rpc");

  return Cause.fail(
    new RpcClientError.RpcClientError({
      reason: new HttpClientError.HttpClientErrorSchema({
        kind: "StatusCodeError",
        cause: new HttpClientError.StatusCodeError({
          request,
          response: HttpClientResponse.fromWeb(
            request,
            new Response(null, { status })
          ),
        }),
      }),
    })
  );
};

const refusedBuildFailure = () => rpcClientStatusFailure(outdatedDesktopStatus);

describe(sharedFailureMessage, () => {
  it("explains when session management needs a fresh sign-in", () => {
    const cause = Cause.fail(
      new AuthClientError({ code: "SESSION_NOT_FRESH", cause: null })
    );

    expect(sharedFailureMessage(cause)).toBe(
      "Sign out and sign in again to manage your sessions."
    );
    expect(shouldReportFailure(cause)).toBe(false);
  });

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

class CustomDomainError extends Schema.TaggedError<CustomDomainError>()(
  "project/CustomError",
  {}
) {}

describe(shouldReportFailure, () => {
  it("reports a defect", () => {
    expect(shouldReportFailure(Cause.die(new Error("Unexpected")))).toBe(true);
  });

  it("reports an RPC client failure other than an unreachable server or outdated build", () => {
    expect(shouldReportFailure(rpcClientStatusFailure(500))).toBe(true);
    expect(shouldReportFailure(rpcClientFailure("DecodeError"))).toBe(true);
    expect(shouldReportFailure(rpcClientFailure("TransportError"))).toBe(false);
    expect(shouldReportFailure(refusedBuildFailure())).toBe(false);
  });

  it("reports IdempotencyConflictError and IdempotencyExpiredError", () => {
    const idempotencyKey = IdempotencyKey.make(generateUuid());

    expect(
      shouldReportFailure(
        Cause.fail(new IdempotencyConflictError({ idempotencyKey }))
      )
    ).toBe(true);
    expect(
      shouldReportFailure(
        Cause.fail(new IdempotencyExpiredError({ idempotencyKey }))
      )
    ).toBe(true);
  });

  it("reports a response that does not decode", () => {
    const exit = Schema.decodeUnknownExit(Schema.String)(1);

    expect(Exit.isFailure(exit) && shouldReportFailure(exit.cause)).toBe(true);
  });

  it("does not report shared failures or unknown rejections", () => {
    expect(shouldReportFailure(Cause.fail(new AuthorizationError()))).toBe(
      false
    );
    expect(shouldReportFailure(Cause.fail(new AuthorizationError()), {})).toBe(
      false
    );
    expect(
      shouldReportFailure(
        Cause.fail(
          new UnknownRejection({ tag: "activity/FutureActivityError" })
        )
      )
    ).toBe(false);
    expect(
      shouldReportFailure(
        Cause.fail(
          new UnknownRejection({ tag: "activity/FutureActivityError" })
        ),
        {}
      )
    ).toBe(false);
  });

  it("does not report a declared domain error when errorMessages is omitted", () => {
    expect(shouldReportFailure(Cause.fail(new CustomDomainError()))).toBe(
      false
    );
  });

  it("reports a declared domain error only when errorMessages omits its tag", () => {
    expect(shouldReportFailure(Cause.fail(new CustomDomainError()), {})).toBe(
      true
    );
    expect(
      shouldReportFailure(Cause.fail(new CustomDomainError()), {
        "project/CustomError": "Custom message",
      })
    ).toBe(false);
  });

  it("does not report an interruption", () => {
    expect(shouldReportFailure(Cause.interrupt())).toBe(false);
    expect(shouldReportFailure(Cause.interrupt(), {})).toBe(false);
  });
});
