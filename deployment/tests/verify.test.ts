import { ConfigProvider, Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { describe, expect, it, vi } from "vite-plus/test";

import { previewOrigin, workerNames } from "../stage.ts";
import { verifyDeployment } from "../verify.ts";

describe("deployment verification", () => {
  it.each(["production", "pr-8"])(
    "checks database health, frontend availability, and CORS for %s",
    async (stage) => {
      const web =
        stage === "production"
          ? `https://app.recount.dev`
          : previewOrigin(stage, workerNames.web, "recount-test");

      const api =
        stage === "production"
          ? `https://client-api.recount.dev`
          : previewOrigin(stage, workerNames.api, "recount-test");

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
            Layer.mergeAll(
              ConfigProvider.layer(
                ConfigProvider.fromEnvRecord({
                  RECOUNT_WEB_DOMAIN: "app.recount.dev",
                  RECOUNT_API_DOMAIN: "client-api.recount.dev",
                  CLOUDFLARE_WORKERS_SUBDOMAIN: "recount-test",
                })
              ),
              FetchHttpClient.layer.pipe(
                Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetch))
              )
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
