import { afterEach, describe, expect, it, vi } from "@effect/vitest";
import {
  ProviderCredentialsRejectedError,
  ProviderUnavailableError,
} from "@recount/domain/connector";
import { Effect, Fiber, Redacted, Schema } from "effect";
import { TestClock } from "effect/testing";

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

  it.effect("retries a rate-limited request", () =>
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

      const fiber = yield* Effect.forkChild((yield* linearApi).getOrganization);
      yield* Effect.yieldNow;
      yield* TestClock.adjust("5 seconds");

      const organization = yield* Fiber.join(fiber);

      expect(organization).toStrictEqual({ id: "org-1" });
      expect(requests).toHaveLength(2);
    })
  );

  it.effect(
    "retries only the failing page when page 2 hits a transient 429",
    () =>
      Effect.gen(function* () {
        let page2Attempts = 0;

        const requests = respondWith((variables) => {
          if (variables.after === undefined) {
            return {
              status: 200,
              body: {
                data: {
                  projects: {
                    nodes: [
                      {
                        id: "p1",
                        name: "Website",
                        color: "#3b82f6",
                        description: "",
                      },
                    ],
                    pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
                  },
                },
              },
            };
          }

          page2Attempts += 1;

          if (page2Attempts === 1) {
            return {
              status: 429,
              body: { errors: [{ message: "Rate limited" }] },
            };
          }

          return {
            status: 200,
            body: {
              data: {
                projects: {
                  nodes: [
                    {
                      id: "p2",
                      name: "App",
                      color: "#ef4444",
                      description: "",
                    },
                  ],
                  pageInfo: { hasNextPage: false, endCursor: "cursor-2" },
                },
              },
            },
          };
        });

        const fiber = yield* Effect.forkChild(
          (yield* linearApi).listActiveProjects
        );

        yield* Effect.yieldNow;
        yield* TestClock.adjust("5 seconds");

        const projects = yield* Fiber.join(fiber);

        expect(projects.map((project) => project.id)).toStrictEqual([
          "p1",
          "p2",
        ]);
        expect(requests).toMatchObject([
          { first: 250, includeArchived: false },
          { first: 250, includeArchived: false, after: "cursor-1" },
          { first: 250, includeArchived: false, after: "cursor-1" },
        ]);
      })
  );

  it.effect("terminates when Linear repeats the same endCursor", () =>
    Effect.gen(function* () {
      const requests = respondWith(() => ({
        status: 200,
        body: {
          data: {
            projects: {
              nodes: [
                {
                  id: "p1",
                  name: "Website",
                  color: "#3b82f6",
                  description: "",
                },
              ],
              pageInfo: { hasNextPage: true, endCursor: "stuck-cursor" },
            },
          },
        },
      }));

      const projects = yield* (yield* linearApi).listActiveProjects;

      expect(projects.map((project) => project.id)).toStrictEqual(["p1", "p1"]);
      expect(requests).toHaveLength(2);
    })
  );

  it.effect(
    "fails with ProviderUnavailableError when transient 429 or 503 retries are exhausted",
    () =>
      Effect.gen(function* () {
        const requests = respondWith(() => ({
          status: 503,
          body: { errors: [{ message: "Service unavailable" }] },
        }));

        const fiber = yield* Effect.forkChild(
          (yield* linearApi).getOrganization.pipe(Effect.flip)
        );

        yield* Effect.yieldNow;
        yield* TestClock.adjust("30 seconds");

        const error = yield* Fiber.join(fiber);

        expect(error).toStrictEqual(
          new ProviderUnavailableError({ provider: "linear" })
        );
        expect(requests).toHaveLength(4);
      })
  );

  it.effect("retries raw fetch TypeError network failures", () =>
    Effect.gen(function* () {
      let attempts = 0;

      vi.stubGlobal("fetch", async () => {
        await Promise.resolve();
        attempts += 1;

        if (attempts === 1) {
          throw new TypeError("fetch failed");
        }

        return Response.json({
          data: {
            organization: {
              id: "org-after-network-blip",
              projectStatuses: [],
            },
          },
        });
      });

      const fiber = yield* Effect.forkChild((yield* linearApi).getOrganization);
      yield* Effect.yieldNow;
      yield* TestClock.adjust("5 seconds");

      const organization = yield* Fiber.join(fiber);

      expect(organization).toStrictEqual({ id: "org-after-network-blip" });
      expect(attempts).toBe(2);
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
