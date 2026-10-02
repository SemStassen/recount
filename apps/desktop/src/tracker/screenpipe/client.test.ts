import { assert, describe, it } from "@effect/vitest";
import type { ActivitySummary } from "@recount/interface/platform";
import type { Schema } from "effect";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { expectTypeOf } from "vite-plus/test";

import {
  activityQuery,
  encodedActivityQuery,
} from "../../../tests/fixtures/activity-query.ts";
import { ScreenpipeClient } from "./client.ts";
import type { paths } from "./generated/api.gen.ts";

const clientLayer = (fetch: typeof globalThis.fetch) =>
  ScreenpipeClient.layer({
    baseUrl: new URL("http://127.0.0.1:43123/"),
    apiKey: "test-screenpipe-key",
  }).pipe(
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetch))
  );

const health = ScreenpipeClient.pipe(
  Effect.flatMap((client) => client.getHealth())
);

describe(ScreenpipeClient, () => {
  it("aborts a stalled health request when its deadline expires", async () => {
    let requestSignal: AbortSignal | null | undefined;

    const layer = clientLayer(async (_input, init) => {
      requestSignal = init?.signal;

      return await Effect.runPromise(Effect.never);
    });

    const exit = await Effect.runPromiseExit(
      health.pipe(Effect.timeout("10 millis"), Effect.provide(layer))
    );

    assert.strictEqual(exit._tag, "Failure");
    assert.strictEqual(requestSignal?.aborted, true);
  });

  it("maps HTTP failures to the generic Screenpipe error", async () => {
    const layer = clientLayer(
      async () => await Promise.resolve(new Response(null, { status: 503 }))
    );

    const error = await Effect.runPromise(
      health.pipe(Effect.provide(layer), Effect.flip)
    );

    assert.strictEqual(error._tag, "desktop/ScreenpipeError");
  });

  it("accepts a healthy Screenpipe sidecar", async () => {
    const layer = clientLayer(
      async () => await Promise.resolve(new Response(null, { status: 204 }))
    );

    const exit = await Effect.runPromiseExit(
      health.pipe(Effect.provide(layer))
    );

    assert.strictEqual(exit._tag, "Success");
  });
});

const querySummary = (response: Schema.Json) =>
  ScreenpipeClient.pipe(
    Effect.flatMap((client) => client.getActivitySummary(activityQuery)),
    Effect.provide(
      clientLayer(async () => await Promise.resolve(Response.json(response)))
    )
  );

describe("activity summary responses", () => {
  it("matches the generated response contract exactly", () => {
    // Effect schemas are readonly; JSON wire contracts do not encode mutability.
    type MutableJson<T> = T extends object
      ? { -readonly [K in keyof T]: MutableJson<T[K]> }
      : T;

    expectTypeOf<MutableJson<typeof ActivitySummary.Encoded>>().toEqualTypeOf<
      paths["/activity-summary"]["get"]["responses"]["200"]["content"]["application/json"]
    >();
  });

  const validSummary = {
    apps: [
      {
        first_seen: "2026-06-09T12:00:00Z",
        frame_count: 80,
        last_seen: "2026-06-09T12:45:00Z",
        minutes: 30,
        name: "Calendar",
      },
    ],
    audio_summary: {
      segment_count: 1,
      speakers: [{ name: "Speaker 1", segment_count: 1 }],
      top_transcriptions: [
        {
          device: "Microphone",
          speaker: "Speaker 1",
          timestamp: "2026-06-09T12:30:00Z",
          transcription: "Planning discussion",
        },
      ],
    },
    data_status: "complete",
    edited_files: [{ frame_count: 4, path: "/workspace/plan.md" }],
    guidance: {
      next_best_query: "planning",
      searched_endpoints: ["search"],
    },
    key_texts: [
      {
        app_name: "Calendar",
        text: "Quarterly planning",
        timestamp: "2026-06-09T12:15:00Z",
        window_name: "Planning",
      },
    ],
    memories: [
      {
        content: "Quarterly planning session",
        created_at: "2026-06-09T12:45:00Z",
        id: 7,
        importance: 0.8,
        source: "screen",
        tags: ["planning"],
      },
    ],
    query_status: "complete",
    recording: {
      audio_segments_in_range: 1,
      frames_in_range: 120,
      last_audio_at: "2026-06-09T12:30:00Z",
      last_frame_at: "2026-06-09T12:59:00Z",
      recent_capture: true,
    },
    snippets: [
      {
        app_name: "Calendar",
        source: "ocr",
        speaker: null,
        text: "Quarterly planning",
        timestamp: "2026-06-09T12:15:00Z",
        window_name: "Planning",
      },
    ],
    time_range: encodedActivityQuery,
    total_active_minutes: 42,
    total_frames: 120,
    windows: [
      {
        app_name: "Calendar",
        browser_url: "",
        frame_count: 80,
        minutes: 30,
        window_name: "Planning",
      },
    ],
  } satisfies paths["/activity-summary"]["get"]["responses"]["200"]["content"]["application/json"];

  it("decodes an activity summary", async () => {
    const summary = await Effect.runPromise(querySummary(validSummary));

    assert.deepStrictEqual(summary, validSummary);
  });

  it("rejects a response that does not match the generated contract", async () => {
    const error = await Effect.runPromise(
      querySummary({ ...validSummary, total_frames: "120" }).pipe(Effect.flip)
    );

    assert.strictEqual(error._tag, "desktop/ScreenpipeError");
  });

  it("accepts nullable optional collections", async () => {
    const summary = await Effect.runPromise(
      querySummary({
        ...validSummary,
        memories: null,
        snippets: null,
      })
    );

    assert.deepStrictEqual(summary, {
      ...validSummary,
      memories: null,
      snippets: null,
    });
  });

  it("decodes the JSON returned by the activity summary endpoint", async () => {
    let requestedUrl: string | undefined;

    const layer = ScreenpipeClient.layer({
      baseUrl: new URL("http://127.0.0.1:43123/"),
      apiKey: "test-screenpipe-key",
    }).pipe(
      Layer.provide(FetchHttpClient.layer),
      Layer.provide(
        Layer.succeed(FetchHttpClient.Fetch, async (input, init) => {
          requestedUrl = input instanceof Request ? input.url : String(input);
          assert.strictEqual(
            new Headers(init?.headers).get("Authorization"),
            "Bearer test-screenpipe-key"
          );

          return await Promise.resolve(Response.json(validSummary));
        })
      )
    );

    const summary = await Effect.runPromise(
      ScreenpipeClient.pipe(
        Effect.flatMap((client) => client.getActivitySummary(activityQuery))
      ).pipe(Effect.provide(layer))
    );

    assert.deepStrictEqual(summary, validSummary);
    assert.ok(requestedUrl !== undefined);
    const url = new URL(requestedUrl);
    assert.strictEqual(url.pathname, "/activity-summary");
    assert.deepStrictEqual(Object.fromEntries(url.searchParams), {
      start_time: encodedActivityQuery.start,
      end_time: encodedActivityQuery.end,
      include_guidance: "false",
      include_memories: "false",
      include_recording: "false",
      include_snippets: "false",
    });
  });
});
