import { describe, expect, it } from "@effect/vitest";
import { ExternalProjectId, ExternalScopeId } from "@recount/kernel";
import {
  Cause,
  Effect,
  Exit,
  Layer,
  Option,
  Predicate,
  Redacted,
  Schema,
} from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ApplyImportCommand } from "../../src/capabilities/integrations/commands.ts";
import { IntegrationOperations } from "../../src/capabilities/integrations/integration-operations.ts";
import { IntegrationQueries } from "../../src/capabilities/integrations/integration-queries.ts";
import { ProviderCredentialsRejectedError } from "../../src/capabilities/integrations/providers/provider.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { Encryption } from "../../src/encryption/encryption.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const credentials = {
  provider: "early",
  secrets: {
    apiKey: Redacted.make("early-key"),
    apiSecret: Redacted.make("early-secret"),
  },
} as const;

const earlyHttpClientLayer = (
  activitiesStatus: number,
  requests: Array<string> = [],
  logoutStatus = 200
) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) => {
      requests.push(`${request.method} ${url.pathname}`);

      if (url.pathname === "/api/v4/developer/logout") {
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(null, { status: logoutStatus })
          )
        );
      }

      if (url.pathname === "/api/v4/developer/sign-in") {
        const signedIn =
          Predicate.isTagged(request.body, "Uint8Array") &&
          Option.isSome(
            Schema.decodeOption(
              Schema.fromJsonString(
                Schema.Struct({
                  apiKey: Schema.Literal("early-key"),
                  apiSecret: Schema.Literal("early-secret"),
                })
              )
            )(new TextDecoder().decode(request.body.body))
          );

        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            signedIn
              ? Response.json({ token: "early-token" })
              : new Response(null, { status: 401 })
          )
        );
      }

      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          request.headers.authorization === "Bearer early-token" &&
            activitiesStatus === 200
            ? Response.json({
                activities: [
                  { id: "201", name: "Design", color: "#a1b2c3" },
                  { id: "202", name: "Meetings", color: "#00ff00" },
                ],
                archivedActivities: [
                  { id: "203", name: "Old work", color: "#000000" },
                ],
              })
            : new Response(null, { status: activitiesStatus })
        )
      );
    })
  );

const testEncryptionLayer = Encryption.layer({
  key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
});

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();

  return yield* seedUserWithWorkspaceMembership({ workspace, role: "owner" });
});

describe("Early project import", () => {
  it.effect("imports active Early activities as projects", () => {
    const requests: Array<string> = [];

    return Effect.gen(function* () {
      const ownerMember = yield* setup;

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(asMember(ownerMember));

      const preview = yield* integrationQueries.previewImport(
        credentials,
        ExternalScopeId.make("early")
      );

      expect(preview).toStrictEqual({
        clients: [],
        projects: [
          {
            externalId: "201",
            name: "Design",
            externalClientId: null,
            projectId: null,
          },
          {
            externalId: "202",
            name: "Meetings",
            externalClientId: null,
            projectId: null,
          },
        ],
      });

      expect(requests).toStrictEqual([
        "POST /api/v4/developer/sign-in",
        "GET /api/v4/activities",
        "POST /api/v4/developer/logout",
      ]);

      const result = yield* integrationOperations.applyImport(
        ApplyImportCommand.make({
          credentials,
          externalScopeId: ExternalScopeId.make("early"),
          externalProjectIds: [ExternalProjectId.make("201")],
          clients: {},
        })
      );

      expect(result).toStrictEqual({ imported: 1 });

      expect(
        (yield* projectQueries.list).map(
          ({ name, color, clientId, externalProject }) => ({
            name,
            color,
            clientId,
            externalProject,
          })
        )
      ).toStrictEqual([
        {
          name: "Design",
          color: "#a1b2c3",
          clientId: null,
          externalProject: { provider: "early" },
        },
      ]);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        earlyHttpClientLayer(200, requests),
        testEncryptionLayer,
      ])
    );
  });

  it.effect("reports a rejected key pair and fails on other errors", () =>
    Effect.gen(function* () {
      const ownerMember = yield* setup;

      const preview = (
        apiSecret: string,
        activitiesStatus: number,
        requests: Array<string> = []
      ) =>
        IntegrationQueries.pipe(
          asMember(ownerMember),
          Effect.flatMap((integrationQueries) =>
            integrationQueries.previewImport(
              {
                ...credentials,
                secrets: {
                  ...credentials.secrets,
                  apiSecret: Redacted.make(apiSecret),
                },
              },
              ExternalScopeId.make("early")
            )
          ),
          Effect.provide(earlyHttpClientLayer(activitiesStatus, requests))
        );

      const rejectedSignIn = yield* preview("wrong-secret", 200).pipe(
        Effect.flip
      );

      expect(rejectedSignIn).toBeInstanceOf(ProviderCredentialsRejectedError);

      const rejectedTokenRequests: Array<string> = [];

      const rejectedToken = yield* preview(
        "early-secret",
        401,
        rejectedTokenRequests
      ).pipe(Effect.flip);

      expect(rejectedToken).toBeInstanceOf(ProviderCredentialsRejectedError);

      expect(rejectedTokenRequests).toStrictEqual([
        "POST /api/v4/developer/sign-in",
        "GET /api/v4/activities",
        "POST /api/v4/developer/logout",
      ]);

      const notFound = yield* preview("early-secret", 404).pipe(Effect.exit);

      expect(Exit.isFailure(notFound) && Cause.hasDies(notFound.cause)).toBe(
        true
      );
    }).pipe(Effect.provide([pgliteRuntimeTestLayer, testEncryptionLayer]))
  );

  it.effect("keeps a preview when signing out fails", () => {
    const requests: Array<string> = [];

    return Effect.gen(function* () {
      const ownerMember = yield* setup;

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const preview = yield* integrationQueries.previewImport(
        credentials,
        ExternalScopeId.make("early")
      );

      expect(preview.projects).toHaveLength(2);

      expect(requests).toContain("POST /api/v4/developer/logout");
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        earlyHttpClientLayer(200, requests, 404),
        testEncryptionLayer,
      ])
    );
  });
});
