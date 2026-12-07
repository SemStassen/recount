import { describe, expect, it } from "@effect/vitest";
import {
  Database,
  jwksTable,
  oauthClientsTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
} from "@recount/domain/time-entry";
import { WorkspaceName } from "@recount/domain/workspace";
import { UpdateSelfWorkspaceMemberCommand } from "@recount/domain/workspace-member";
import {
  AuthorizationError,
  generateUuid,
  IdempotencyKey,
  ProjectId,
  Slug,
  TimeEntryId,
  Transaction,
  WorkspaceAccessDeniedError,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import type { WorkspacePermission, WorkspaceRole } from "@recount/kernel";
import {
  mcpResources,
  mcpResourceUrl,
  oauthWorkspaceIdClaim,
} from "@recount/protocol/oauth";
import type { McpResource } from "@recount/protocol/oauth";
import { AppRpcs, McpRpcs } from "@recount/protocol/rpc";
import { IdentityRpcs } from "@recount/protocol/rpc/identity";
import { ProjectRpcs } from "@recount/protocol/rpc/project";
import { RejectedPushOutcome } from "@recount/protocol/rpc/sync";
import { WorkspaceRpcs } from "@recount/protocol/rpc/workspace";
import { WorkspaceInvitationRecipientRpcs } from "@recount/protocol/rpc/workspace-invitation-recipient";
import { workspaceHeaders } from "@recount/protocol/workspace";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Layer, Record, Schema } from "effect";
import { FetchHttpClient, HttpRouter } from "effect/http";
import { HttpApiError } from "effect/http-api";
import { RpcClient, RpcSerialization, RpcTest } from "effect/rpc";
import {
  decodeProtectedHeader,
  exportJWK,
  generateKeyPair,
  SignJWT,
} from "jose";

import {
  BetterAuth,
  OauthAccessTokenVerifier,
  OauthConsentResolver,
  WorkspaceMemberResolver,
} from "#auth";
import { FileUrls } from "#capabilities/file";
import { statelessCapabilitiesLayer } from "#execution";
import { appRpcHandlersLayer } from "#rpc";
import { mcpDoorRpcMiddlewareLayer } from "#rpc/mcp-door";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { rpcRouterLayer } from "../../src/http/routes/rpc.ts";
import {
  makeOauthAuthorizationServer,
  mcpClientId,
  readJson,
} from "../harness/oauth.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const coreRpcRoutesLayer = rpcRouterLayer.pipe(
  Layer.provide(
    Layer.mergeAll(
      WorkspaceMemberResolver.layer,
      OauthConsentResolver.layer,
      FileUrls.layer({ baseUrl: "https://uploads.test" }),
      statelessCapabilitiesLayer
    )
  )
);

type CoreRuntimeServices = Exclude<
  Layer.Services<typeof coreRpcRoutesLayer>,
  BetterAuth | OauthAccessTokenVerifier | HttpRouter.HttpRouter
>;

/**
 * Both RPC doors of the core over HTTP, with a real Better Auth on the test database. Each core has
 * its own origins, because the key cache of the access token verifier lives for the process.
 */
const makeCore = Effect.fnUntraced(function* () {
  const baseUrl = `https://${generateUuid()}.api.recount.test`;
  const mcpOrigin = `https://${generateUuid()}.mcp.recount.test`;

  const authorizationServer = yield* makeOauthAuthorizationServer({
    baseUrl,
    mcpOrigin,
  });

  const runtimeContext = yield* Effect.context<CoreRuntimeServices>();

  const { handler } = yield* Effect.acquireRelease(
    Effect.sync(() =>
      HttpRouter.toWebHandler(
        coreRpcRoutesLayer.pipe(
          Layer.provide(
            OauthAccessTokenVerifier.layer({ baseUrl, mcpOrigin }).pipe(
              Layer.provideMerge(
                Layer.succeed(BetterAuth, authorizationServer.betterAuth)
              )
            )
          ),
          Layer.provide(Layer.succeedContext(runtimeContext))
        ),
        { disableLogger: true }
      )
    ),
    ({ dispose }) =>
      Effect.promise(async () => {
        await dispose();
      })
  );

  const rpcProtocolLayer = (path: string) =>
    RpcClient.layerProtocolHttp({ url: `${baseUrl}${path}` }).pipe(
      Layer.provide(
        FetchHttpClient.layer.pipe(
          Layer.provide(
            Layer.succeed(
              FetchHttpClient.Fetch,
              async (input, init) => await handler(new Request(input, init))
            )
          )
        )
      ),
      Layer.provide(RpcSerialization.layerNdjson)
    );

  const mcpDoor = yield* RpcClient.make(McpRpcs).pipe(
    Effect.provide(rpcProtocolLayer("/rpc/mcp"))
  );

  const appDoor = yield* RpcClient.make(AppRpcs).pipe(
    Effect.provide(rpcProtocolLayer("/rpc"))
  );

  return {
    ...authorizationServer,
    baseUrl,
    mcpOrigin,
    handler,
    mcpDoor,
    appDoor,
  };
});

type Core = Effect.Success<ReturnType<typeof makeCore>>;

const outcomeOf = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.match({
      onSuccess: () => "allowed",
      onFailure: (error) => error,
    })
  );

const bearer = (token: string) => ({
  headers: { authorization: `Bearer ${token}` },
});

const base64Url = (text: string) => Buffer.from(text).toString("base64url");

const decodeJwtPayload = (jwt: string) =>
  Schema.decodeSync(
    Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json))
  )(Buffer.from(jwt.split(".")[1] ?? "", "base64url").toString("utf-8"));

const timeRange = {
  start: DateTime.makeUnsafe("2026-10-01T00:00:00Z"),
  end: DateTime.makeUnsafe("2026-10-02T00:00:00Z"),
};

const callGrantedQueryRpcs = (core: Core, token: string) =>
  Effect.all(
    {
      "workspace-member/get-self": outcomeOf(
        core.mcpDoor["workspace-member/get-self"](undefined, bearer(token))
      ),
      "project/list": outcomeOf(
        core.mcpDoor["project/list"](undefined, bearer(token))
      ),
      "client/list": outcomeOf(
        core.mcpDoor["client/list"](undefined, bearer(token))
      ),
      "activity/list": outcomeOf(
        core.mcpDoor["activity/list"](undefined, bearer(token))
      ),
      "workspace-member/list": outcomeOf(
        core.mcpDoor["workspace-member/list"](undefined, bearer(token))
      ),
      "time-entry/list": outcomeOf(
        core.mcpDoor["time-entry/list"](timeRange, bearer(token))
      ),
      "spend/list": outcomeOf(
        core.mcpDoor["spend/list"](undefined, bearer(token))
      ),
      "budget/list-project-burns": outcomeOf(
        core.mcpDoor["budget/list-project-burns"](undefined, bearer(token))
      ),
    },
    { concurrency: 1 }
  );

const requestLine = (
  id: string,
  tag: string,
  headers: ReadonlyArray<readonly [string, string]>
) =>
  `{"_tag":"Request","id":${JSON.stringify(id)},"tag":${JSON.stringify(tag)},"payload":null,"headers":${JSON.stringify(headers)}}`;

const getSelfLine = (
  id: string,
  headers: ReadonlyArray<readonly [string, string]> = []
) => requestLine(id, "workspace-member/get-self", headers);

const RpcExitLine = Schema.Struct({
  requestId: Schema.String,
  exit: Schema.Union([
    Schema.TaggedStruct("Success", {}),
    Schema.TaggedStruct("Failure", {
      cause: Schema.Array(
        Schema.Union([
          Schema.TaggedStruct("Fail", {
            error: Schema.Struct({ _tag: Schema.String }),
          }),
          Schema.TaggedStruct("Die", { defect: Schema.String }),
        ])
      ),
    }),
  ]),
});

/** Each exit of an ndjson RPC response, in request order: `Success`, the tag of a failure, or the message of a defect. */
const exitLabelsOf = (body: string) =>
  body
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => Schema.decodeSync(Schema.fromJsonString(RpcExitLine))(line))
    .toSorted((left, right) => left.requestId.localeCompare(right.requestId))
    .map(({ exit }) =>
      "cause" in exit
        ? exit.cause
            .map((reason) =>
              "error" in reason ? reason.error._tag : reason.defect
            )
            .join(", ")
        : "Success"
    );

const setup = Effect.fnUntraced(function* (role: WorkspaceRole) {
  const core = yield* makeCore();

  const workspaceMember = yield* seedUserWithWorkspaceMembership({
    workspace: yield* seedWorkspace(),
    role,
  });

  const session = yield* core.signIn(workspaceMember);

  const mintFor = (scope: string, resource: McpResource = mcpResources.mcp) =>
    core.mintAccessToken({
      cookie: session.cookie,
      scope,
      resource: mcpResourceUrl(core.mcpOrigin, resource),
    });

  return { core, workspaceMember, session, mintFor };
});

const pushOutcomeOf = (
  core: Core,
  token: string,
  commands: Parameters<Core["mcpDoor"]["sync/push"]>[0]["commands"]
) =>
  core.mcpDoor["sync/push"](
    { idempotencyKey: IdempotencyKey.make(generateUuid()), commands },
    bearer(token)
  ).pipe(
    Effect.match({
      onSuccess: (outcome) =>
        Schema.is(RejectedPushOutcome)(outcome)
          ? { rejected: outcome.error }
          : "Applied",
      onFailure: (error) => error,
    })
  );

const createTimeEntryFor = ({ activeWorkspaceMember }: SeededWorkspaceMember) =>
  CreateTimeEntryCommand.make({
    workspaceMemberId: activeWorkspaceMember.id,
    interval: {
      start: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
      end: DateTime.makeUnsafe("2026-10-01T10:00:00Z"),
    },
  });

const refusedFor = (permission: WorkspacePermission) =>
  new AuthorizationError({ permission });

const memberQueryOutcomes = {
  "workspace-member/get-self": "allowed",
  "project/list": "allowed",
  "client/list": "allowed",
  "activity/list": "allowed",
  "workspace-member/list": "allowed",
  "time-entry/list": "allowed",
  "spend/list": refusedFor("spend:read"),
  "budget/list-project-burns": refusedFor("budget:read"),
};

const adminQueryOutcomes = {
  ...memberQueryOutcomes,
  "spend/list": "allowed",
  "budget/list-project-burns": "allowed",
};

const ungrantedQueryOutcomes = {
  "workspace-member/get-self": "allowed",
  "project/list": refusedFor("project:read"),
  "client/list": refusedFor("client:read"),
  "activity/list": refusedFor("activity:read"),
  "workspace-member/list": refusedFor("workspace-member:read"),
  "time-entry/list": refusedFor("time-entry:read-own"),
  "spend/list": refusedFor("spend:read"),
  "budget/list-project-burns": refusedFor("budget:read"),
};

describe("the mcp door", () => {
  it.effect.each([
    ["member", memberQueryOutcomes],
    ["admin", adminQueryOutcomes],
    ["owner", adminQueryOutcomes],
  ] as const)(
    "requires the role and the scope of each Query RPC for a %s",
    ([role, grantedOutcomes]) =>
      Effect.gen(function* () {
        const { core, mintFor } = yield* setup(role);

        const readOutcomes = yield* callGrantedQueryRpcs(
          core,
          yield* mintFor("openid read")
        );

        const ungrantedOutcomes = yield* callGrantedQueryRpcs(
          core,
          yield* mintFor("openid")
        );

        expect(readOutcomes).toStrictEqual(grantedOutcomes);
        expect(ungrantedOutcomes).toStrictEqual(ungrantedQueryOutcomes);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "lets a write grant push only the Sync Commands on the grant table",
    () =>
      Effect.gen(function* () {
        const { core, workspaceMember, mintFor } = yield* setup("member");
        const readToken = yield* mintFor("openid read");
        const writeToken = yield* mintFor("openid write");
        const createTimeEntry = createTimeEntryFor(workspaceMember);

        const deleteTimeEntry = DeleteTimeEntryCommand.make({
          timeEntryId: TimeEntryId.make(generateUuid()),
        });

        const outcomes = {
          create: yield* pushOutcomeOf(core, writeToken, [createTimeEntry]),
          delete: yield* pushOutcomeOf(core, writeToken, [deleteTimeEntry]),
          updateSelf: yield* pushOutcomeOf(core, writeToken, [
            UpdateSelfWorkspaceMemberCommand.make({ patch: {} }),
          ]),
          createThenDelete: yield* pushOutcomeOf(core, writeToken, [
            createTimeEntryFor(workspaceMember),
            deleteTimeEntry,
          ]),
          readGrantCreate: yield* pushOutcomeOf(core, readToken, [
            createTimeEntryFor(workspaceMember),
          ]),
        };

        expect(outcomes).toStrictEqual({
          create: "Applied",
          delete: new AuthorizationError(),
          updateSelf: new AuthorizationError(),
          createThenDelete: new AuthorizationError(),
          readGrantCreate: {
            rejected: refusedFor("time-entry:write-own"),
          },
        });
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("caps a grant by the MCP resource of its audience", () =>
    Effect.gen(function* () {
      const { core, workspaceMember, mintFor } = yield* setup("member");
      const claims = decodeJwtPayload(yield* mintFor("openid write"));

      const readonlyWriteToken = yield* core.signJwt({
        ...claims,
        aud: mcpResourceUrl(core.mcpOrigin, mcpResources.readonlyMcp),
        scope: "openid write",
      });

      const outcome = yield* pushOutcomeOf(core, readonlyWriteToken, [
        createTimeEntryFor(workspaceMember),
      ]);

      expect(outcome).toStrictEqual({
        rejected: refusedFor("time-entry:write-own"),
      });
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "narrows an earlier token when a later consent of the same client narrows",
    () =>
      Effect.gen(function* () {
        const { core, workspaceMember, mintFor } = yield* setup("member");
        const writeToken = yield* mintFor("openid write");

        const beforeNarrowing = yield* pushOutcomeOf(core, writeToken, [
          createTimeEntryFor(workspaceMember),
        ]);

        yield* mintFor("openid read", mcpResources.readonlyMcp);

        const afterNarrowing = {
          push: yield* pushOutcomeOf(core, writeToken, [
            createTimeEntryFor(workspaceMember),
          ]),
          read: yield* outcomeOf(
            core.mcpDoor["project/list"](undefined, bearer(writeToken))
          ),
        };

        expect({ beforeNarrowing, afterNarrowing }).toStrictEqual({
          beforeNarrowing: "Applied",
          afterNarrowing: {
            push: { rejected: refusedFor("time-entry:write-own") },
            read: "allowed",
          },
        });
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses every RPC of a User as Unauthorized, and every other unlisted RPC",
    () =>
      Effect.gen(function* () {
        const { core, mintFor } = yield* setup("owner");
        const token = yield* mintFor("openid write");

        const userRpcOutcomes = {
          "identity/get-user-preferences": yield* outcomeOf(
            core.mcpDoor["identity/get-user-preferences"](
              undefined,
              bearer(token)
            )
          ),
          "identity/update-user-preferences": yield* outcomeOf(
            core.mcpDoor["identity/update-user-preferences"](
              { patch: {} },
              bearer(token)
            )
          ),
          "identity/set-last-active-workspace": yield* outcomeOf(
            core.mcpDoor["identity/set-last-active-workspace"](
              { workspaceId: WorkspaceId.make(generateUuid()) },
              bearer(token)
            )
          ),
          "workspace/create": yield* outcomeOf(
            core.mcpDoor["workspace/create"](
              {
                name: WorkspaceName.make("New workspace"),
                slug: Slug.make("new-workspace"),
                timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
              },
              bearer(token)
            )
          ),
          "workspace/list": yield* outcomeOf(
            core.mcpDoor["workspace/list"](undefined, bearer(token))
          ),
          "workspace-invitation/accept": yield* outcomeOf(
            core.mcpDoor["workspace-invitation/accept"](
              {
                workspaceInvitationId:
                  WorkspaceInvitationId.make(generateUuid()),
              },
              bearer(token)
            )
          ),
        };

        const unlistedRpcOutcomes = {
          "project/get": yield* outcomeOf(
            core.mcpDoor["project/get"](
              { id: ProjectId.make(generateUuid()) },
              bearer(token)
            )
          ),
          "workspace-invitation/get": yield* outcomeOf(
            core.mcpDoor["workspace-invitation/get"](
              { id: WorkspaceInvitationId.make(generateUuid()) },
              bearer(token)
            )
          ),
        };

        const userRpcTags = [
          ...IdentityRpcs.requests.keys(),
          ...WorkspaceRpcs.requests.keys(),
          ...WorkspaceInvitationRecipientRpcs.requests.keys(),
        ];

        expect(Object.keys(userRpcOutcomes).toSorted()).toStrictEqual(
          userRpcTags.toSorted()
        );
        expect(Object.values(userRpcOutcomes)).toStrictEqual(
          userRpcTags.map(() => new HttpApiError.Unauthorized())
        );
        expect(unlistedRpcOutcomes).toStrictEqual({
          "project/get": new AuthorizationError(),
          "workspace-invitation/get": new AuthorizationError(),
        });
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "accepts only a valid access token for one of its MCP resources",
    () =>
      Effect.gen(function* () {
        const { core, session, mintFor } = yield* setup("owner");
        const token = yield* mintFor("openid read");
        const claims = decodeJwtPayload(token);

        const withoutClaim = (name: string) =>
          Object.fromEntries(
            Object.entries(claims).filter(([claim]) => claim !== name)
          );

        const getSelf = (options: {
          readonly headers: Record<string, string>;
        }) =>
          outcomeOf(
            core.mcpDoor["workspace-member/get-self"](undefined, options)
          );

        const signed = (payload: typeof claims) =>
          core
            .signJwt(payload)
            .pipe(Effect.flatMap((jwt) => getSelf(bearer(jwt))));

        const outcomes = {
          resigned: yield* signed(claims),
          otherAudience: yield* signed({
            ...claims,
            aud: "https://other-stage-mcp.recount.test/mcp",
          }),
          otherIssuer: yield* signed({
            ...claims,
            iss: "https://other-stage-api.recount.test/api/auth",
          }),
          expired: yield* signed({
            ...claims,
            exp: Math.floor(Date.UTC(2026, 0, 1) / 1000),
          }),
          withoutAzp: yield* signed(withoutClaim("azp")),
          withoutClientId: yield* signed(withoutClaim("client_id")),
          withoutSubject: yield* signed(withoutClaim("sub")),
          withoutWorkspace: yield* signed(withoutClaim(oauthWorkspaceIdClaim)),
          bothMcpResources: yield* signed({
            ...claims,
            aud: Object.values(mcpResources).map((mcpResource) =>
              mcpResourceUrl(core.mcpOrigin, mcpResource)
            ),
          }),
          senderBound: yield* signed({ ...claims, cnf: { jkt: "thumbprint" } }),
          dpopScheme: yield* getSelf({
            headers: { authorization: `DPoP ${token}` },
          }),
          malformed: yield* getSelf(bearer("not-a-jwt")),
          headerNotBase64: yield* getSelf(bearer("!!!.e30.c2ln")),
          headerNotJson: yield* getSelf(
            bearer(`${base64Url("notjson")}.e30.c2ln`)
          ),
          headerNull: yield* getSelf(bearer(`${base64Url("null")}.e30.c2ln`)),
          noCredential: yield* getSelf({ headers: {} }),
          sessionBearer: yield* getSelf(bearer(session.sessionToken)),
          sessionCookie: yield* getSelf({
            headers: { cookie: session.cookie },
          }),
        };

        const { resigned, ...refused } = outcomes;

        expect(resigned).toBe("allowed");
        expect(refused).toStrictEqual(
          Record.map(refused, () => new HttpApiError.Unauthorized())
        );
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses the grant of a suspended Workspace Member", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const transaction = yield* Transaction;
      const { core, workspaceMember, mintFor } = yield* setup("member");
      const token = yield* mintFor("openid read");

      yield* transaction.withTransaction(workspaceMember.actor.workspaceId)(
        database.drizzle
          .update(workspaceMembersTable)
          .set({ status: "inactive", role: null })
          .where(
            eq(
              workspaceMembersTable.id,
              workspaceMember.activeWorkspaceMember.id
            )
          )
          .execute()
      );

      const outcome = yield* outcomeOf(
        core.mcpDoor["project/list"](undefined, bearer(token))
      );

      expect(outcome).toStrictEqual(
        new WorkspaceAccessDeniedError({
          workspaceId: workspaceMember.actor.workspaceId,
        })
      );
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses a token without exp, with alg none, or with HS256 under a valid key ID",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const { core, mintFor } = yield* setup("owner");
        const token = yield* mintFor("openid read");
        const claims = decodeJwtPayload(token);

        const { kid: issuerKeyId } = yield* Schema.decodeUnknownEffect(
          Schema.Struct({ kid: Schema.String })
        )(decodeProtectedHeader(token));

        // A second key of the issuer, so the test can sign claims that Better Auth's signer always completes.
        const testKeyId = generateUuid();

        const { publicKey, privateKey } = yield* Effect.promise(
          async () => await generateKeyPair("EdDSA", { extractable: true })
        );

        const publicJwk = yield* Effect.promise(
          async () => await exportJWK(publicKey)
        );

        yield* database.drizzle
          .insert(jwksTable)
          .values({
            id: testKeyId,
            publicKey: JSON.stringify(publicJwk),
            privateKey: "unused",
            algorithm: "EdDSA",
            curve: "Ed25519",
          })
          .execute();

        const signWithTestKey = (payload: typeof claims) =>
          Effect.promise(
            async () =>
              await new SignJWT(payload)
                .setProtectedHeader({ alg: "EdDSA", kid: testKeyId })
                .sign(privateKey)
          );

        const getSelf = (jwt: string) =>
          outcomeOf(
            core.mcpDoor["workspace-member/get-self"](undefined, bearer(jwt))
          );

        const { exp: _exp, ...claimsWithoutExp } = claims;

        const hs256 = yield* Effect.promise(
          async () =>
            await new SignJWT(claims)
              .setProtectedHeader({ alg: "HS256", kid: issuerKeyId })
              .sign(
                new TextEncoder().encode("0123456789abcdef0123456789abcdef")
              )
        );

        const outcomes = {
          testKey: yield* getSelf(yield* signWithTestKey(claims)),
          withoutExp: yield* getSelf(yield* signWithTestKey(claimsWithoutExp)),
          algNone: yield* getSelf(
            `${base64Url(JSON.stringify({ alg: "none", kid: issuerKeyId }))}.${base64Url(JSON.stringify(claims))}.`
          ),
          hs256: yield* getSelf(hs256),
        };

        expect(outcomes).toStrictEqual({
          testKey: "allowed",
          withoutExp: new HttpApiError.Unauthorized(),
          algNone: new HttpApiError.Unauthorized(),
          hs256: new HttpApiError.Unauthorized(),
        });
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "ends a grant when its consent goes or its client is disabled",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const { core, session, mintFor } = yield* setup("member");

        const projects = (token: string) =>
          outcomeOf(core.mcpDoor["project/list"](undefined, bearer(token)));

        const consentedToken = yield* mintFor("openid read");
        const beforeRevocation = yield* projects(consentedToken);

        const [consent] = yield* readJson(
          yield* core.handle(
            new Request(`${core.baseUrl}/api/auth/oauth2/get-consents`, {
              headers: { cookie: session.cookie },
            })
          ),
          Schema.Array(Schema.Struct({ id: Schema.String }))
        );

        yield* core.handle(
          new Request(`${core.baseUrl}/api/auth/oauth2/delete-consent`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              cookie: session.cookie,
            },
            body: JSON.stringify({ id: consent?.id }),
          })
        );

        const afterRevocation = yield* projects(consentedToken);
        const reconsentedToken = yield* mintFor("openid read");
        const afterReconsent = yield* projects(reconsentedToken);

        yield* database.drizzle
          .update(oauthClientsTable)
          .set({ isDisabled: true })
          .where(eq(oauthClientsTable.clientId, mcpClientId))
          .execute();

        const afterDisabling = yield* projects(reconsentedToken);

        expect({
          beforeRevocation,
          afterRevocation,
          afterReconsent,
          afterDisabling,
        }).toStrictEqual({
          beforeRevocation: "allowed",
          afterRevocation: new HttpApiError.Unauthorized(),
          afterReconsent: "allowed",
          afterDisabling: new HttpApiError.Unauthorized(),
        });
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "answers requests that a typed client cannot send, and only on its own path",
    () =>
      Effect.gen(function* () {
        const { core, mintFor } = yield* setup("owner");
        const token = yield* mintFor("openid read");

        const tokenHeader = ["authorization", `Bearer ${token}`] as const;

        const post = (
          path: string,
          lines: ReadonlyArray<string>,
          headers: Record<string, string> = {}
        ) =>
          Effect.promise(async () => {
            const response = await core.handler(
              new Request(`${core.baseUrl}${path}`, {
                method: "POST",
                headers: { "content-type": "application/ndjson", ...headers },
                body: `${lines.join("\n")}\n`,
              })
            );

            return response.status === 200
              ? exitLabelsOf(await response.text())
              : response.status;
          });

        const outcomes = {
          unknownTag: yield* post("/rpc/mcp", [
            requestLine("1", "workspace/unknown", [tokenHeader]),
          ]),
          messageHeader: yield* post("/rpc/mcp", [
            getSelfLine("1", [tokenHeader]),
          ]),
          httpHeader: yield* post("/rpc/mcp", [getSelfLine("1")], {
            authorization: `Bearer ${token}`,
          }),
          httpAndMessageHeader: yield* post(
            "/rpc/mcp",
            [getSelfLine("1", [tokenHeader])],
            { authorization: `Bearer ${token}` }
          ),
          batchWithOneBadToken: yield* post("/rpc/mcp", [
            getSelfLine("1", [tokenHeader]),
            getSelfLine("2", [["authorization", "Bearer not-a-jwt"]]),
          ]),
          trailingSlash: yield* post("/rpc/mcp/", [
            getSelfLine("1", [tokenHeader]),
          ]),
          upperCase: yield* post("/RPC/MCP", [getSelfLine("1", [tokenHeader])]),
          doubleSlash: yield* post("//rpc//mcp", [
            getSelfLine("1", [tokenHeader]),
          ]),
          appDoor: yield* post("/RPC/", [getSelfLine("1", [tokenHeader])]),
          belowDoor: yield* post("/rpc/mcp/x", [
            getSelfLine("1", [tokenHeader]),
          ]),
        };

        expect(outcomes).toStrictEqual({
          unknownTag: ["Unknown request tag: workspace/unknown"],
          messageHeader: ["Success"],
          httpHeader: ["Success"],
          // The server joins both values into one header, which holds no token.
          httpAndMessageHeader: ["Unauthorized"],
          batchWithOneBadToken: ["Success", "Unauthorized"],
          trailingSlash: ["Success"],
          upperCase: ["Success"],
          doubleSlash: ["Success"],
          appDoor: ["Unauthorized"],
          belowDoor: 404,
        });
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses a Workspace RPC that no OAuth grant authenticated", () =>
    Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(ProjectRpcs).pipe(
        Effect.provide(
          Layer.merge(appRpcHandlersLayer, mcpDoorRpcMiddlewareLayer).pipe(
            Layer.provide(
              Layer.mergeAll(
                Layer.succeed(
                  OauthAccessTokenVerifier,
                  OauthAccessTokenVerifier.of({
                    verify: () =>
                      Effect.die(new Error("Unexpected token verification")),
                  })
                ),
                OauthConsentResolver.layer,
                WorkspaceMemberResolver.layer,
                FileUrls.layer({ baseUrl: "https://uploads.test" }),
                statelessCapabilitiesLayer
              )
            )
          )
        )
      );

      const error = yield* client["project/list"]().pipe(Effect.flip);

      expect(error).toStrictEqual(new HttpApiError.Unauthorized());
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );
});

describe("the app door", () => {
  it.effect(
    "accepts the session and refuses an access token, and a header cannot change the door",
    () =>
      Effect.gen(function* () {
        const { core, workspaceMember, session, mintFor } =
          yield* setup("owner");

        const token = yield* mintFor("openid read");
        const workspace = workspaceHeaders(workspaceMember.actor.workspaceId);

        const outcomes = {
          appSession: yield* outcomeOf(
            core.appDoor["project/list"](undefined, {
              headers: { ...workspace, cookie: session.cookie },
            })
          ),
          appAccessToken: yield* outcomeOf(
            core.appDoor["project/list"](undefined, {
              headers: { ...workspace, authorization: `Bearer ${token}` },
            })
          ),
          mcpSessionWithWorkspace: yield* outcomeOf(
            core.mcpDoor["project/list"](undefined, {
              headers: { ...workspace, cookie: session.cookie },
            })
          ),
        };

        expect(outcomes).toStrictEqual({
          appSession: "allowed",
          appAccessToken: new HttpApiError.Unauthorized(),
          mcpSessionWithWorkspace: new HttpApiError.Unauthorized(),
        });
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );
});
