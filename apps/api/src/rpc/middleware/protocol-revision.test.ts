import { describe, expect, it } from "@effect/vitest";
import {
  minimumProtocolRevision,
  protocolRevision,
  protocolRevisionHeader,
} from "@recount/protocol/rpc/v1";
import { ClientOutdatedError } from "@recount/protocol/rpc/v1/errors";
import { ProtocolRevisionRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Option, Schema } from "effect";
import { Headers } from "effect/http";
import { Rpc, RpcMessage } from "effect/rpc";

import { protocolRevisionRpcMiddlewareLayer } from "./protocol-revision.ts";

const outdatedRevision = "2000-01-01";

// The handler dies with this marker, so a served request surfaces it as the defect.
const served = Symbol("served");

const serve = (headers: Headers.Input) =>
  ProtocolRevisionRpcMiddleware.pipe(
    Effect.flatMap((middleware) =>
      middleware(Effect.die(served), {
        client: new Rpc.ServerClient(1),
        requestId: RpcMessage.RequestId(1),
        rpc: Rpc.make("test", { success: Schema.Void }),
        payload: undefined,
        headers: Headers.fromInput(headers),
      })
    ),
    Effect.provide(protocolRevisionRpcMiddlewareLayer)
  );

describe("Protocol revision floor", () => {
  it.effect("serves the current build", () =>
    Effect.gen(function* () {
      const defect = yield* serve({
        [protocolRevisionHeader]: protocolRevision,
      }).pipe(Effect.catchDefect(Effect.succeed));

      expect(defect).toBe(served);
    })
  );

  it.effect("refuses a build below the minimum revision", () =>
    Effect.gen(function* () {
      const error = yield* serve({
        [protocolRevisionHeader]: outdatedRevision,
      }).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ClientOutdatedError({
          protocolRevision: Option.some(outdatedRevision),
          minimumProtocolRevision,
        })
      );
    })
  );

  it.effect("refuses a build that sends no revision", () =>
    Effect.gen(function* () {
      const error = yield* serve({}).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ClientOutdatedError({
          protocolRevision: Option.none(),
          minimumProtocolRevision,
        })
      );
    })
  );
});
