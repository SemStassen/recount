import { describe, expect, it } from "@effect/vitest";
import { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { Effect, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import {
  ApplyImportCommand,
  ClientImport,
} from "../../src/capabilities/integrations/commands.ts";
import { IntegrationOperations } from "../../src/capabilities/integrations/integration-operations.ts";
import { asMember, postgresRuntimeTestLayer } from "../harness/runtime.ts";

// Both Float projects belong to one Float client, so both Imports try to create its Client.
const floatHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request, url) =>
    Effect.succeed(
      HttpClientResponse.fromWeb(
        request,
        Response.json(
          url.pathname === "/v3/projects"
            ? [
                { project_id: 101, name: "Acme website", client_id: 1 },
                { project_id: 102, name: "Acme app", client_id: 1 },
              ]
            : [{ client_id: 1, name: "Acme" }],
          { headers: { "X-Pagination-Page-Count": "1" } }
        )
      )
    )
  )
);

describe("Concurrent Float imports", () => {
  it.effect("create one Client for an external client they share", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const ownerMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const importProject = (externalProjectId: string) =>
        IntegrationOperations.pipe(
          asMember(ownerMember),
          Effect.flatMap((integrationOperations) =>
            integrationOperations.applyImport(
              ApplyImportCommand.make({
                provider: "float",
                credentials: Redacted.make({ apiKey: "float-token" }),
                externalProjectIds: [ExternalProjectId.make(externalProjectId)],
                clients: {
                  [ExternalClientId.make("1")]: ClientImport.cases.Create.make(
                    {}
                  ),
                },
              })
            )
          )
        );

      yield* Effect.all([importProject("101"), importProject("102")], {
        concurrency: "unbounded",
      });

      const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));

      expect(
        (yield* clientQueries.list).map((client) => client.name)
      ).toStrictEqual(["Acme"]);
    }).pipe(
      Effect.provide(
        Layer.mergeAll(postgresRuntimeTestLayer, floatHttpClientLayer)
      )
    )
  );
});
