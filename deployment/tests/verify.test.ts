import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { describe, expect, it, vi } from "vite-plus/test";

import { previewOrigin, projectSettings, workerNames } from "../config.ts";
import { verifyDeployment } from "../verify.ts";

describe("deployment verification", () => {
  it.each(["production", "pr-8"])(
    "checks database health, frontend availability, and CORS for %s",
    async (stage) => {
      const web =
        stage === "production"
          ? `https://${projectSettings.webDomain}`
          : previewOrigin(stage, workerNames.web);

      const api =
        stage === "production"
          ? `https://${projectSettings.clientApiDomain}`
          : previewOrigin(stage, workerNames.api);

      const fetch = vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValueOnce(
          Response.json(
            { status: "ok" },
            {
              headers: {
                "Access-Control-Allow-Origin": web,
                "Access-Control-Allow-Credentials": "true",
              },
            }
          )
        )
        .mockResolvedValueOnce(
          new Response("<!doctype html><title>Recount</title>")
        );

      await Effect.runPromise(
        verifyDeployment(stage).pipe(
          Effect.provide(
            FetchHttpClient.layer.pipe(
              Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetch))
            )
          )
        )
      );

      expect(
        fetch.mock.calls.map(([url]) => (url instanceof URL ? url.href : url))
      ).toStrictEqual([`${api}/health`, new URL(web).href]);
      expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).get("origin")).toBe(
        web
      );
    }
  );
});
