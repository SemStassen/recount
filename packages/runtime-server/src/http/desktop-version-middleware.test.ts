import { describe, expect, it } from "@effect/vitest";
import * as SemVersion from "@recount/kernel/sem-version";
import {
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/desktop-version";
import { Effect, Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { desktopVersionMiddleware } from "./desktop-version-middleware.ts";

const served = 204;

const minimumDesktopVersion = SemVersion.make({
  major: 0,
  minor: 4,
  patch: 10,
});

const statusFor = (headers: Record<string, string>) =>
  Effect.acquireUseRelease(
    Effect.sync(() =>
      HttpRouter.toWebHandler(
        HttpRouter.add(
          "POST",
          "/rpc",
          HttpServerResponse.empty({ status: served })
        ).pipe(
          Layer.provide(desktopVersionMiddleware(minimumDesktopVersion).layer)
        ),
        { disableLogger: true }
      )
    ),
    ({ handler }) =>
      Effect.promise(async () => {
        const response = await handler(
          new Request("http://localhost/rpc", { method: "POST", headers })
        );

        return response.status;
      }),
    ({ dispose }) =>
      Effect.promise(async () => {
        await dispose();
      })
  );

describe("Desktop version middleware", () => {
  it.effect("serves a desktop build at or above the minimum", () =>
    Effect.gen(function* () {
      const versions = ["0.4.10", "0.4.11", "0.10.0", "1.0.0"];

      const statuses = yield* Effect.forEach(versions, (version) =>
        statusFor({ [desktopVersionHeader]: version })
      );

      expect(statuses).toStrictEqual(versions.map(() => served));
    })
  );

  it.effect("refuses a desktop build below the minimum", () =>
    Effect.gen(function* () {
      const status = yield* statusFor({ [desktopVersionHeader]: "0.4.9" });

      expect(status).toBe(outdatedDesktopStatus);
    })
  );

  it.effect("refuses a desktop build whose version it cannot read", () =>
    Effect.gen(function* () {
      const versions = ["0.5.0-beta.1", "9007199254740992.1.0"];

      const statuses = yield* Effect.forEach(versions, (version) =>
        statusFor({ [desktopVersionHeader]: version })
      );

      expect(statuses).toStrictEqual(versions.map(() => outdatedDesktopStatus));
    })
  );

  it.effect("serves a browser, which sends no version", () =>
    Effect.gen(function* () {
      const status = yield* statusFor({});

      expect(status).toBe(served);
    })
  );
});
