import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { HttpEffect } from "effect/http";

import { clientApiHttpApp } from "../src/client-api-http-app.ts";

const origin = "https://client-api.recount.test";
const webAppOrigin = "https://app.recount.test";

class CoreUnreachable {
  readonly _tag = "CoreUnreachable";
}

interface FakeCore {
  readonly requests: Array<Request>;
  readonly fetch: (request: Request) => Effect.Effect<Response>;
}

const makeFakeCore = (
  answer: (request: Request) => Response = () =>
    new Response("core", { status: 200 })
): FakeCore => {
  const requests: Array<Request> = [];

  return {
    requests,
    fetch: (request) =>
      Effect.sync(() => {
        requests.push(request);

        return answer(request);
      }),
  };
};

const makeClientApi = <E>(
  coreFetch: (request: Request) => Effect.Effect<Response, E>,
  options: { readonly localUploadsPath?: `/${string}` } = {}
) => {
  const handler = HttpEffect.toWebHandler(
    clientApiHttpApp({ coreFetch, trustedOrigins: [webAppOrigin], ...options })
  );

  return Effect.succeed(async (request: Request) => await handler(request));
};

const send = (
  handle: (request: Request) => Promise<Response>,
  request: Request
) => Effect.promise(async () => await handle(request));

describe("the client API", () => {
  it.effect.each([
    ["POST", "/rpc"],
    ["GET", "/health"],
    ["GET", "/api/auth/get-session"],
    ["GET", "/api/auth/oauth2/authorize?client_id=a&scope=openid%20read"],
    ["POST", "/api/auth/sign-in/email-otp"],
    ["GET", "/.well-known/oauth-authorization-server/api/auth"],
  ] as const)("forwards %s %s to the core unchanged", ([method, path]) =>
    Effect.gen(function* () {
      const core = makeFakeCore();
      const handle = yield* makeClientApi(core.fetch);
      const body = method === "POST" ? '{"_tag":"Request"}' : null;

      const response = yield* send(
        handle,
        new Request(`${origin}${path}`, {
          method,
          headers: {
            cookie: "session=a",
            authorization: "Bearer desktop",
            "user-agent": "Recount",
            "cf-connecting-ip": "192.0.2.1",
          },
          body,
        })
      );

      const [forwarded] = core.requests;

      expect({
        status: response.status,
        body: yield* Effect.promise(async () => await response.text()),
        url: forwarded?.url,
        method: forwarded?.method,
        headers: Object.fromEntries(forwarded?.headers ?? []),
        forwardedBody: yield* Effect.promise(
          async () => (await forwarded?.text()) ?? ""
        ),
      }).toStrictEqual({
        status: 200,
        body: "core",
        url: `${origin}${path}`,
        method,
        headers: {
          authorization: "Bearer desktop",
          "cf-connecting-ip": "192.0.2.1",
          cookie: "session=a",
          "user-agent": "Recount",
          ...(body !== null && { "content-type": "text/plain;charset=UTF-8" }),
        },
        forwardedBody: body ?? "",
      });
    })
  );

  it.effect.each([
    "/",
    "/mcp",
    "/rpc/mcp",
    "/RPC/MCP",
    "/Rpc/Mcp",
    "/rpc/mcp/",
    "//rpc//mcp",
    "/rpc//mcp",
    "/rpc/%6Dcp",
    "/rpc/%6dcp",
    "/rpc%2Fmcp",
    "/RPC",
    "/rpc/",
    "//rpc",
    "/rpc//",
    "/%72pc",
    "/health/",
    "/HEALTH",
    "/api/auth",
    "/api/auth/",
    "/API/AUTH/get-session",
    "/api/auth//get-session",
    "/api/auth/get-session/",
    "/api/auth/%2e%2e/%2e%2e/rpc/mcp",
    "/api/auth/x%2F..%2F..%2Frpc%2Fmcp",
    "/.well-known",
    "/.well-known/",
    "/uploads/workspace/file",
    "/rpc\\mcp",
    "/RPC\\MCP",
    "/rpc\\",
    "/rpc;mcp",
    "/rpc;/mcp",
    "/rpc;",
    "/rpc%09",
    "/rpc%0A",
    "/rpc%0D%0A/mcp",
    "/rpc/m\tcp",
    "/rpc\uFF0Fmcp",
    "/rpc%EF%BC%8Fmcp",
    "/https://client-api.recount.test/rpc/mcp",
    "/rpc/mcp?door=app",
  ])("answers %s with 404 and never calls the core", (path) =>
    Effect.gen(function* () {
      const core = makeFakeCore();
      const handle = yield* makeClientApi(core.fetch);

      const statuses = yield* Effect.forEach(
        ["GET", "POST", "OPTIONS"],
        (method) =>
          send(
            handle,
            new Request(`${origin}${path}`, {
              method,
              headers: {
                origin: webAppOrigin,
                "access-control-request-method": "POST",
              },
            })
          ).pipe(Effect.map(({ status }) => status))
      );

      expect({ statuses, coreCalls: core.requests.length }).toStrictEqual({
        statuses: [404, 404, 404],
        coreCalls: 0,
      });
    })
  );

  it.effect.each([
    ["/api/auth/x/%2e%2e/rpc/mcp", "/api/auth/rpc/mcp"],
    ["/api/auth/x/../get-session", "/api/auth/get-session"],
    ["/api/auth/./get-session", "/api/auth/get-session"],
    ["/r\tpc", "/rpc"],
  ] as const)(
    "checks %s as the URL parser spells it, and forwards that spelling",
    ([path, normalizedPath]) =>
      Effect.gen(function* () {
        const core = makeFakeCore();
        const handle = yield* makeClientApi(core.fetch);

        const response = yield* send(handle, new Request(`${origin}${path}`));

        expect({
          status: response.status,
          forwarded: core.requests.map(({ url }) => url),
        }).toStrictEqual({
          status: 200,
          forwarded: [`${origin}${normalizedPath}`],
        });
      })
  );

  it.effect(
    "drops the forwarding headers that a client can set, and keeps cf-connecting-ip",
    () =>
      Effect.gen(function* () {
        const core = makeFakeCore();
        const handle = yield* makeClientApi(core.fetch);

        yield* send(
          handle,
          new Request(`${origin}/api/auth/sign-in/email-otp`, {
            method: "POST",
            headers: {
              "cf-connecting-ip": "192.0.2.1",
              forwarded: "for=198.51.100.7",
              "true-client-ip": "198.51.100.7",
              "x-client-ip": "198.51.100.7",
              "x-forwarded-for": "198.51.100.7",
              "x-forwarded-host": "evil.example",
              "x-forwarded-proto": "http",
              "x-real-ip": "198.51.100.7",
            },
          })
        );

        expect(
          Object.fromEntries(core.requests[0]?.headers ?? [])
        ).toStrictEqual({ "cf-connecting-ip": "192.0.2.1" });
      })
  );

  it.effect("appends the CORS Vary value to the core's Vary", () =>
    Effect.gen(function* () {
      const core = makeFakeCore(
        () => new Response("{}", { headers: { vary: "Accept-Encoding" } })
      );

      const handle = yield* makeClientApi(core.fetch);

      const response = yield* send(
        handle,
        new Request(`${origin}/rpc`, {
          method: "POST",
          headers: { origin: webAppOrigin },
        })
      );

      expect(response.headers.get("vary")).toBe("Accept-Encoding, Origin");
    })
  );

  it.effect("forwards uploads only where local development serves them", () =>
    Effect.gen(function* () {
      const core = makeFakeCore();

      const handle = yield* makeClientApi(core.fetch, {
        localUploadsPath: "/uploads",
      });

      const statuses = yield* Effect.forEach(
        ["/uploads/workspace/file", "/uploads/workspace", "/uploads//file"],
        (path) =>
          send(handle, new Request(`${origin}${path}`)).pipe(
            Effect.map(({ status }) => status)
          )
      );

      expect({
        statuses,
        forwarded: core.requests.map(({ url }) => url),
      }).toStrictEqual({
        statuses: [200, 404, 404],
        forwarded: [`${origin}/uploads/workspace/file`],
      });
    })
  );

  it.effect(
    "does not follow the core's redirects and returns them unchanged",
    () =>
      Effect.gen(function* () {
        const core = makeFakeCore(
          () =>
            new Response(null, {
              status: 302,
              headers: { location: `${webAppOrigin}/oauth/consent?x=1` },
            })
        );

        const handle = yield* makeClientApi(core.fetch);

        const response = yield* send(
          handle,
          new Request(`${origin}/api/auth/oauth2/authorize`)
        );

        expect({
          redirectMode: core.requests[0]?.redirect,
          status: response.status,
          location: response.headers.get("location"),
        }).toStrictEqual({
          redirectMode: "manual",
          status: 302,
          location: `${webAppOrigin}/oauth/consent?x=1`,
        });
      })
  );

  it.effect.each([
    ["without an origin", {}],
    ["from the web app", { origin: webAppOrigin }],
  ] as const)(
    "passes every set-cookie and the set-auth-token header through %s",
    ([, headers]) =>
      Effect.gen(function* () {
        const setCookies = [
          "__Secure-recount.session_token=a.b; Path=/; Expires=Wed, 06 Jan 2027 10:00:00 GMT; HttpOnly; Secure; SameSite=Lax",
          "__Secure-recount.session_data=c; Max-Age=300; Path=/; HttpOnly; Secure; SameSite=Lax; Partitioned",
          "recount.dont_remember=; Max-Age=0; Path=/",
        ];

        const core = makeFakeCore(() => {
          const coreHeaders = new Headers({ "set-auth-token": "token-1" });

          for (const setCookie of setCookies) {
            coreHeaders.append("set-cookie", setCookie);
          }

          return new Response("{}", { headers: coreHeaders });
        });

        const handle = yield* makeClientApi(core.fetch);

        const response = yield* send(
          handle,
          new Request(`${origin}/api/auth/sign-in/email-otp`, {
            method: "POST",
            headers,
          })
        );

        expect({
          setCookies: response.headers.getSetCookie(),
          setAuthToken: response.headers.get("set-auth-token"),
        }).toStrictEqual({ setCookies, setAuthToken: "token-1" });
      })
  );

  it.effect(
    "answers a trusted origin with cookie CORS, and OAuth discovery with open CORS",
    () =>
      Effect.gen(function* () {
        const core = makeFakeCore();
        const handle = yield* makeClientApi(core.fetch);

        const corsOf = (path: string, requestOrigin: string) =>
          send(
            handle,
            new Request(`${origin}${path}`, {
              headers: { origin: requestOrigin },
            })
          ).pipe(
            Effect.map(({ headers }) => ({
              allowOrigin: headers.get("access-control-allow-origin"),
              allowCredentials: headers.get("access-control-allow-credentials"),
            }))
          );

        expect({
          rpc: yield* corsOf("/rpc", webAppOrigin),
          discovery: yield* corsOf(
            "/.well-known/oauth-authorization-server/api/auth",
            "https://agent.example"
          ),
        }).toStrictEqual({
          rpc: { allowOrigin: webAppOrigin, allowCredentials: "true" },
          discovery: { allowOrigin: "*", allowCredentials: null },
        });
      })
  );

  it.effect("answers 502 when the core cannot be reached", () =>
    Effect.gen(function* () {
      const handle = yield* makeClientApi(() =>
        Effect.fail(new CoreUnreachable())
      );

      const response = yield* send(handle, new Request(`${origin}/rpc`));

      expect(response.status).toBe(502);
    })
  );
});
