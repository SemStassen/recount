import { afterEach, describe, expect, it, vi } from "@effect/vitest";
import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import { Effect, Redacted, Schema } from "effect";

import { LinearApiClient } from "#capabilities/connector/adapters";

const credentials = {
  provider: "linear",
  secrets: { apiKey: Redacted.make("linear-token") },
} as const;

const LinearRequestVariables = Schema.Struct({
  first: Schema.optional(Schema.Int),
  after: Schema.optional(Schema.String),
  includeArchived: Schema.optional(Schema.Boolean),
});

type LinearRequestVariables = typeof LinearRequestVariables.Type;

const LinearRequestBody = Schema.fromJsonString(
  Schema.Struct({ variables: LinearRequestVariables })
);

// The Linear SDK sends every request through the global fetch.
const respondWith = (
  respond: (variables: LinearRequestVariables) => {
    readonly status: number;
    readonly body: object;
  }
) => {
  const requests: Array<LinearRequestVariables> = [];

  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const { variables } = Schema.decodeSync(LinearRequestBody)(
      await new Response(init.body).text()
    );

    requests.push(variables);

    const { status, body } = respond(variables);

    return Response.json(body, { status });
  });

  return requests;
};

const linearApi = LinearApiClient.make.pipe(
  Effect.map((linearApiClient) => linearApiClient(credentials))
);

describe("reading Linear", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.effect.each([
    [
      "an authentication error",
      400,
      {
        errors: [
          {
            message: "Authentication required, not authenticated",
            extensions: { type: "authentication error" },
          },
        ],
      },
    ],
    ["403", 403, { errors: [{ message: "Forbidden" }] }],
  ] as const)("refuses a key Linear answers with %s", ([, status, body]) =>
    Effect.gen(function* () {
      respondWith(() => ({ status, body }));

      const error = yield* (yield* linearApi).getOrganization.pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ProviderCredentialsRejectedError({ provider: "linear" })
      );
    })
  );

  // Live clock: the retry waits for its backoff.
  it.live("retries a rate-limited request", () =>
    Effect.gen(function* () {
      let attempts = 0;

      const requests = respondWith(() => {
        attempts += 1;

        if (attempts === 1) {
          return {
            status: 429,
            body: { errors: [{ message: "Rate limited" }] },
          };
        }

        return {
          status: 200,
          body: {
            data: { organization: { id: "org-1", projectStatuses: [] } },
          },
        };
      });

      const organization = yield* (yield* linearApi).getOrganization;

      expect(organization).toStrictEqual({ id: "org-1" });
      expect(requests).toHaveLength(2);
    })
  );

  it.effect("reads every page of active projects", () =>
    Effect.gen(function* () {
      const pages = [
        {
          nodes: [{ id: "p1", name: "Website", color: "#3b82f6" }],
          pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
        },
        {
          nodes: [{ id: "p2", name: "App", color: "#ef4444" }],
          pageInfo: { hasNextPage: false, endCursor: "cursor-2" },
        },
      ];

      const requests = respondWith((variables) => ({
        status: 200,
        body: {
          data: {
            projects: variables.after === undefined ? pages[0] : pages[1],
          },
        },
      }));

      const projects = yield* (yield* linearApi).listActiveProjects;

      expect(projects.map((project) => project.id)).toStrictEqual(["p1", "p2"]);
      expect(requests).toMatchObject([
        { first: 250, includeArchived: false },
        { first: 250, includeArchived: false, after: "cursor-1" },
      ]);
    })
  );
});
