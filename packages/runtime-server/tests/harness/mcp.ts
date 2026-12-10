import { expect } from "@effect/vitest";
import { generateUuid } from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Layer, Redacted, Ref, Schema } from "effect";
import { McpSchema } from "effect/ai";
import { HttpRouter, HttpServer } from "effect/http";

import { BetterAuth, WorkspaceActorResolver } from "#auth";
import { statelessCapabilitiesLayer } from "#execution";
import { mcpHttpLayer } from "#mcp";
import { RateLimits } from "#rate-limits";

import { seedUserWithWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  decodeJsonResponse,
  makeCimdHttpClientLayer,
  mintOauthTokens,
} from "./oauth.ts";
import type { DpopClient } from "./oauth.ts";
import type { pgliteRuntimeTestLayer } from "./runtime.ts";
import { unexpectedMailer } from "./runtime.ts";

type McpPostRequest =
  | { readonly method: "tools/list"; readonly params: Record<string, never> }
  | {
      readonly method: "tools/call";
      readonly params: {
        readonly name: string;
        readonly arguments: object;
      };
    };

const authSecret = "0123456789abcdef0123456789abcdef";
const webAppOrigin = "https://app.recount.test";
const clientId = "https://client.example/oauth-client.json";
const redirectUri = "https://client.example/callback";

export const makeMcpTestHarness = Effect.fnUntraced(function* (options?: {
  readonly role?: WorkspaceRole;
  readonly rateLimitResult?: Effect.Effect<boolean>;
}) {
  const baseUrl = `https://api-${generateUuid()}.recount.test`;
  const workspace = yield* seedWorkspace();

  const workspaceMember = yield* seedUserWithWorkspaceMember({
    workspace,
    role: options?.role ?? "admin",
  });

  const otpRef = yield* Ref.make("");

  const testMailer = Mailer.of({
    ...unexpectedMailer,
    sendSignInOtp: ({ otp }) => Ref.set(otpRef, otp),
  });

  const cimdHttpClientLayer = makeCimdHttpClientLayer({
    clientId,
    clientName: "Example MCP Client",
    redirectUri,
  });

  const rateLimitResult = options?.rateLimitResult ?? Effect.succeed(true);

  const rateLimitsLayer = Layer.succeed(
    RateLimits,
    RateLimits.of({ allows: () => rateLimitResult })
  );

  const baseTestContext =
    yield* Effect.context<Layer.Success<typeof pgliteRuntimeTestLayer>>();

  const testServicesLayer = Layer.mergeAll(
    Layer.succeedContext(baseTestContext),
    Layer.succeed(Mailer, testMailer),
    cimdHttpClientLayer,
    rateLimitsLayer
  );

  const authLayer = BetterAuth.layer({
    secret: Redacted.make(authSecret),
    baseUrl,
    webAppOrigin,
    trustedOrigins: [webAppOrigin],
  }).pipe(Layer.provide(WorkspaceActorResolver.layer));

  const sharedContext = yield* Layer.build(
    Layer.mergeAll(
      authLayer,
      WorkspaceActorResolver.layer,
      statelessCapabilitiesLayer,
      HttpServer.layerServices
    ).pipe(Layer.provideMerge(testServicesLayer))
  );

  const { handler: webHandler, dispose } = HttpRouter.toWebHandler(
    mcpHttpLayer([webAppOrigin]).pipe(
      Layer.provide(Layer.succeedContext(sharedContext))
    )
  );

  yield* Effect.addFinalizer(() => Effect.promise(dispose));

  const mintTokens = (scope: string, dpop?: DpopClient) =>
    mintOauthTokens({
      baseUrl,
      webAppOrigin,
      clientId,
      redirectUri,
      workspaceId: workspace.id,
      userId: workspaceMember.user.id,
      email: workspaceMember.user.email,
      otpRef,
      scope,
      dpop,
    }).pipe(Effect.provide(sharedContext));

  const mintAccessToken = (scope: string, dpop?: DpopClient) =>
    mintTokens(scope, dpop).pipe(Effect.map((tokens) => tokens.access_token));

  const handleAuth = (request: Request) =>
    BetterAuth.use((auth) =>
      auth.use(async (client) => await client.handler(request))
    ).pipe(Effect.provide(sharedContext));

  const postMcp = (
    body: McpPostRequest,
    token?: string,
    origin?: string,
    dpopProof?: string
  ) =>
    Effect.promise(async () => {
      const headers = new Headers({
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": body.method,
      });

      if (body.method === "tools/call") {
        headers.set("mcp-name", body.params.name);
      }

      if (token !== undefined) {
        const scheme = dpopProof === undefined ? "Bearer" : "DPoP";
        headers.set("authorization", `${scheme} ${token}`);
      }

      if (dpopProof !== undefined) {
        headers.set("dpop", dpopProof);
      }

      if (origin !== undefined) {
        headers.set("origin", origin);
      }

      return await webHandler(
        new Request(`${baseUrl}/mcp`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: body.method,
            params: {
              _meta: {
                "io.modelcontextprotocol/protocolVersion": "2026-07-28",
                "io.modelcontextprotocol/clientCapabilities": {},
              },
              ...body.params,
            },
          }),
        })
      );
    });

  const client = Effect.fnUntraced(function* (scope: string) {
    const token = yield* mintAccessToken(scope);

    const listResponse = yield* postMcp(
      { method: "tools/list", params: {} },
      token
    );

    expect(listResponse.status).toBe(200);

    const {
      result: { tools },
    } = yield* decodeJsonResponse(
      listResponse,
      Schema.Struct({
        ...McpSchema.JsonRpcResponse.members[0].fields,
        result: McpSchema.ListToolsResult,
      })
    );

    const callToolResult = Effect.fnUntraced(function* (
      name: string,
      args: Schema.JsonObject
    ) {
      const response = yield* postMcp(
        { method: "tools/call", params: { name, arguments: args } },
        token
      );

      expect(response.status).toBe(200);

      const { result } = yield* decodeJsonResponse(
        response,
        Schema.Struct({
          ...McpSchema.JsonRpcResponse.members[0].fields,
          result: McpSchema.CallToolResult,
        })
      );

      return result;
    });

    const callTool = Effect.fnUntraced(function* <S extends Schema.Top>(
      name: string,
      args: Schema.JsonObject,
      schema: S
    ) {
      const result = yield* callToolResult(name, args);
      expect(result.isError).not.toBe(true);

      return yield* Schema.decodeUnknownEffect(schema)(
        result.structuredContent
      );
    });

    return { token, tools, callTool, callToolResult };
  });

  return {
    client,
    baseUrl,
    workspace,
    workspaceMember,
    mintAccessToken,
    mintTokens,
    handleAuth,
    postMcp,
  };
});
