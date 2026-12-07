import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Redacted } from "effect";
import { HttpRouter } from "effect/http";

import { CodeExecutor } from "#code-executor";
import { McpCallRateLimit } from "#rate-limits/mcp-call-rate-limit";

import { mcpHttpLayer } from "../../src/http/mcp-http-layer.ts";

const mcpOrigin = "https://mcp.recount.test";

// Neither request reaches the database, so nothing listens on this URL.
const unusedConnectionString = "postgres://recount@127.0.0.1:1/recount";

const makeMcpHttpHandler = Effect.acquireRelease(
  Effect.sync(() =>
    HttpRouter.toWebHandler(
      mcpHttpLayer({
        db: { connectionString: Redacted.make(unusedConnectionString) },
        resourceServer: { mcpOrigin, apiOrigin: "https://api.recount.test" },
      }).pipe(
        Layer.provide(
          Layer.succeed(
            CodeExecutor,
            CodeExecutor.of({
              run: () => Effect.die(new Error("Unexpected code run")),
            })
          )
        ),
        Layer.provide(
          Layer.succeed(
            McpCallRateLimit,
            McpCallRateLimit.of({
              allows: () => Effect.die(new Error("Unexpected rate limit")),
            })
          )
        )
      ),
      { disableLogger: true }
    )
  ),
  ({ dispose }) =>
    Effect.promise(async () => {
      await dispose();
    })
);

describe(mcpHttpLayer, () => {
  it.effect(
    "answers a preflight with open CORS without credentials and refuses a cookie",
    () =>
      Effect.gen(function* () {
        const { handler } = yield* makeMcpHttpHandler;

        const preflight = yield* Effect.promise(
          async () =>
            await handler(
              new Request(`${mcpOrigin}/mcp`, {
                method: "OPTIONS",
                headers: {
                  origin: "https://client.example",
                  "access-control-request-method": "POST",
                  "access-control-request-headers": "authorization",
                },
              })
            )
        );

        expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
        expect(
          preflight.headers.get("access-control-allow-credentials")
        ).toBeNull();

        const cookieOnly = yield* Effect.promise(
          async () =>
            await handler(
              new Request(`${mcpOrigin}/mcp`, {
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  cookie: "recount.session_token=session",
                  origin: "https://client.example",
                },
                body: JSON.stringify({
                  jsonrpc: "2.0",
                  id: 1,
                  method: "tools/list",
                }),
              })
            )
        );

        expect(cookieOnly.status).toBe(401);
        expect(cookieOnly.headers.get("access-control-allow-origin")).toBe("*");
        expect(cookieOnly.headers.get("www-authenticate")).toContain(
          `resource_metadata="${mcpOrigin}/.well-known/oauth-protected-resource/mcp"`
        );
      }).pipe(Effect.scoped)
  );
});
