import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { postgresTestDatabaseUrl } from "@recount/db/tests/harness/postgres";
import { Effect, Path, Redacted, Schema, Stream } from "effect";
import {
  Cookies,
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
} from "effect/http";
import { ChildProcess } from "effect/process";

const webAppOrigin = "https://app.recount.test";

const ListenLog = Schema.Struct({
  message: Schema.String.check(Schema.isPattern(/^Listening on /u)),
});

const SignInOtpLog = Schema.Struct({
  message: Schema.Tuple([
    Schema.Literal("Mail"),
    Schema.Struct({ kind: Schema.Literal("sign-in-otp"), otp: Schema.String }),
  ]),
});

// Lint keeps protocol out of the core app, so this test writes the ndjson wire of one RPC.
const getUserPreferencesLine = `{"_tag":"Request","id":"1","tag":"identity/get-user-preferences","payload":null,"headers":[]}\n`;

const RpcExitLine = Schema.fromJsonString(
  Schema.Struct({
    exit: Schema.Union([
      Schema.TaggedStruct("Success", { value: Schema.Unknown }),
      Schema.TaggedStruct("Failure", {
        cause: Schema.Array(
          Schema.Struct({ error: Schema.Struct({ _tag: Schema.String }) })
        ),
      }),
    ]),
  })
);

/** Boots `src/bun.ts` on a new database. It answers on a free port and logs JSON lines. */
const startBunHost = Effect.gen(function* () {
  const path = yield* Path.Path;
  const databaseUrl = yield* postgresTestDatabaseUrl;

  const host = yield* ChildProcess.make(
    "bun",
    [
      "--no-env-file",
      yield* path.fromFileUrl(new URL("../src/bun.ts", import.meta.url)),
    ],
    {
      env: {
        RECOUNT_NON_PRODUCTION_HOST: "1",
        HOST: "127.0.0.1",
        PORT: "0",
        DATABASE_URL: Redacted.value(databaseUrl),
        BETTER_AUTH_SECRET: "bun-host-test-secret-with-32-characters",
        ENCRYPTION_KEY: "cGxhY2Vob2xkZXJfZW5jcnlwdGlvbl9rZXlfMTIzNDU=",
        CLIENT_API_ORIGIN: "https://client-api.recount.test",
        WEB_APP_ORIGIN: webAppOrigin,
        MCP_ORIGIN: "https://mcp.recount.test",
      },
      extendEnv: true,
      stderr: "inherit",
      forceKillAfter: "1 second",
    }
  );

  const logs = yield* host.stdout.pipe(
    Stream.decodeText(),
    Stream.splitLines,
    Stream.toQueue({ capacity: "unbounded" })
  );

  /** Waits for the next log line of this shape. Earlier lines of other shapes are dropped. */
  const nextLog = <S extends Schema.Decoder<unknown>>(
    schema: S,
    expected: string
  ) =>
    Stream.fromQueue(logs).pipe(
      Stream.filterMap(
        Schema.decodeUnknownResult(Schema.fromJsonString(schema))
      ),
      Stream.runHead,
      Effect.flatMap(
        Effect.fromOption(
          () => new Error(`The Bun host exited before it logged ${expected}.`)
        )
      ),
      Effect.orDie,
      Effect.timeoutOrElse({
        duration: "20 seconds",
        orElse: () =>
          Effect.die(new Error(`The Bun host did not log ${expected}.`)),
      })
    );

  const { message } = yield* nextLog(ListenLog, "its listen address");

  return { url: message.slice("Listening on ".length), nextLog };
});

describe("Bun host of the core", () => {
  it.live(
    "serves health, auth keys and an authenticated RPC off Cloudflare",
    () =>
      Effect.gen(function* () {
        const host = yield* startBunHost;

        const httpClient = yield* HttpClient.HttpClient;

        const postJson = (path: string, body: Record<string, string>) =>
          HttpClientRequest.post(`${host.url}${path}`).pipe(
            HttpClientRequest.setHeader("origin", webAppOrigin),
            HttpClientRequest.bodyJsonUnsafe(body),
            httpClient.execute
          );

        const health = yield* httpClient.get(`${host.url}/health`);

        expect(health.status).toBe(200);

        const jwks = yield* httpClient.get(`${host.url}/api/auth/jwks`);

        expect(jwks.status).toBe(200);

        /** The preferences, or the tags of the errors that the core answers with. */
        const getUserPreferences = Effect.fnUntraced(function* (
          cookie: string
        ) {
          const response = yield* HttpClientRequest.post(
            `${host.url}/rpc`
          ).pipe(
            HttpClientRequest.setHeader("cookie", cookie),
            HttpClientRequest.bodyText(
              getUserPreferencesLine,
              "application/ndjson"
            ),
            httpClient.execute
          );

          const { exit } = yield* Schema.decodeEffect(RpcExitLine)(
            (yield* response.text).trim()
          );

          return "cause" in exit
            ? exit.cause.map(({ error }) => error._tag)
            : exit.value;
        });

        expect(yield* getUserPreferences("")).toStrictEqual(["Unauthorized"]);

        const email = "bun-host@recount.test";
        yield* postJson("/api/auth/email-otp/send-verification-otp", {
          email,
          type: "sign-in",
        });

        const {
          message: [, { otp }],
        } = yield* host.nextLog(SignInOtpLog, "the sign-in code");

        const signIn = yield* postJson("/api/auth/sign-in/email-otp", {
          email,
          otp,
        });

        expect(signIn.status).toBe(200);

        expect(
          yield* getUserPreferences(Cookies.toCookieHeader(signIn.cookies))
        ).toStrictEqual({ weekStartsOn: "monday", clockFormat: "24h" });
      }).pipe(
        Effect.scoped,
        Effect.provide([NodeServices.layer, FetchHttpClient.layer])
      ),
    60_000
  );
});
