import { describe, expect, it } from "@effect/vitest";
import { desktopVersionHeader } from "@recount/protocol/rpc/v1";
import type { DesktopVersion } from "@recount/protocol/rpc/v1";
import { ClientOutdatedError } from "@recount/protocol/rpc/v1/errors";
import { DesktopVersionRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Option, Schema } from "effect";
import { Headers } from "effect/http";
import { Rpc, RpcMessage } from "effect/rpc";

import { desktopVersionRpcMiddlewareLayer } from "./desktop-version.ts";

// The handler dies with this marker, so a served request surfaces it as the defect.
const served = Symbol("served");

const serve = (
  minimumDesktopVersion: Option.Option<DesktopVersion>,
  headers: Headers.Input
) =>
  DesktopVersionRpcMiddleware.pipe(
    Effect.flatMap((middleware) =>
      middleware(Effect.die(served), {
        client: new Rpc.ServerClient(1),
        requestId: RpcMessage.RequestId(1),
        rpc: Rpc.make("test", { success: Schema.Void }),
        payload: undefined,
        headers: Headers.fromInput(headers),
      })
    ),
    Effect.provide(desktopVersionRpcMiddlewareLayer(minimumDesktopVersion))
  );

const minimum = Option.some("0.4.10");

describe("Desktop version floor", () => {
  it.effect("serves a desktop build at or above the minimum", () =>
    Effect.gen(function* () {
      const versions = ["0.4.10", "0.4.11", "0.10.0", "1.0.0"];

      // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach takes a function, not a thisArg.
      const defects = yield* Effect.forEach(versions, (version) =>
        serve(minimum, { [desktopVersionHeader]: version }).pipe(
          Effect.catchDefect(Effect.succeed)
        )
      );

      expect(defects).toStrictEqual(versions.map(() => served));
    })
  );

  it.effect("refuses a desktop build below the minimum", () =>
    Effect.gen(function* () {
      const error = yield* serve(minimum, {
        [desktopVersionHeader]: "0.4.9",
      }).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ClientOutdatedError({
          desktopVersion: "0.4.9",
          minimumDesktopVersion: "0.4.10",
        })
      );
    })
  );

  it.effect("serves a browser, which sends no version", () =>
    Effect.gen(function* () {
      const defect = yield* serve(minimum, {}).pipe(
        Effect.catchDefect(Effect.succeed)
      );

      expect(defect).toBe(served);
    })
  );

  it.effect("serves every desktop build without a minimum", () =>
    Effect.gen(function* () {
      const defect = yield* serve(Option.none(), {
        [desktopVersionHeader]: "0.0.1",
      }).pipe(Effect.catchDefect(Effect.succeed));

      expect(defect).toBe(served);
    })
  );
});
