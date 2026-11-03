import { describe, expect, it } from "@effect/vitest";
import { ExternalProjectId } from "@recount/kernel";
import { Cause, Effect, Exit, Layer, Predicate, Redacted } from "effect";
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

const source = {
  provider: "early",
  credentials: Redacted.make({
    apiKey: "early-key",
    apiSecret: "early-secret",
  }),
} as const;

const earlyHttpClientLayer = (activitiesStatus: number) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) => {
      if (url.pathname === "/api/v4/developer/sign-in") {
        const signedIn =
          Predicate.isTagged(request.body, "Uint8Array") &&
          new TextDecoder()
            .decode(request.body.body)
            .includes('"apiSecret":"early-secret"');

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
  it.effect("imports active Early activities as projects", () =>
    Effect.gen(function* () {
      const ownerMember = yield* setup;

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(asMember(ownerMember));

      const preview = yield* integrationQueries.previewImport(source);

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

      const result = yield* integrationOperations.applyImport(
        ApplyImportCommand.make({
          source,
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
        earlyHttpClientLayer(200),
        testEncryptionLayer,
      ])
    )
  );

  it.effect("reports a rejected key pair and fails on other errors", () =>
    Effect.gen(function* () {
      const ownerMember = yield* setup;

      const preview = (
        previewCredentials: typeof source.credentials,
        activitiesStatus: number
      ) =>
        IntegrationQueries.pipe(
          asMember(ownerMember),
          Effect.flatMap((integrationQueries) =>
            integrationQueries.previewImport({
              provider: "early",
              credentials: previewCredentials,
            })
          ),
          Effect.provide(earlyHttpClientLayer(activitiesStatus))
        );

      const rejected = yield* preview(
        Redacted.make({ apiKey: "early-key", apiSecret: "wrong-secret" }),
        200
      ).pipe(Effect.flip);

      expect(rejected).toBeInstanceOf(ProviderCredentialsRejectedError);

      const notFound = yield* preview(source.credentials, 404).pipe(
        Effect.exit
      );

      expect(Exit.isFailure(notFound) && Cause.hasDies(notFound.cause)).toBe(
        true
      );
    }).pipe(Effect.provide([pgliteRuntimeTestLayer, testEncryptionLayer]))
  );
});
