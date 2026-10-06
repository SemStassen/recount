import { assert, describe, it } from "@effect/vitest";
import type { RecordedActivitySummary } from "@recount/interface/platform";
import type { Schema } from "effect";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/unstable/http";

import { ScreenpipeClient } from "../../src/recorder/screenpipe/client.ts";
import type { paths } from "../../src/recorder/screenpipe/generated/api.gen.ts";
import {
  recordedActivityQuery,
  encodedRecordedActivityQuery,
} from "../fixtures/recorded-activity-query.ts";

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
  it.effect(
    "pages through a multi-day interval rather than silently keeping only the first page",
    () =>
      Effect.gen(function* () {
        const start = Date.parse("2026-10-02T08:00:00Z");
        const end = start + 3 * 86_400_000;
        const offsets: Array<number> = [];

        const layer = clientLayer(async (input) => {
          const url = new URL(input instanceof Request ? input.url : input);
          assert.strictEqual(
            url.searchParams.get("start_time"),
            new Date(start).toISOString()
          );
          assert.strictEqual(
            url.searchParams.get("end_time"),
            new Date(end).toISOString()
          );
          const offset = Number(url.searchParams.get("offset"));
          offsets.push(offset);
          const size = offset === 0 ? 500 : 1;

          return await Promise.resolve(
            Response.json({
              data: Array.from({ length: size }, (_, i) => ({
                type: "OCR",
                content: {
                  frame_id: offset + i,
                  timestamp: new Date(
                    start + (offset + i) * 1000
                  ).toISOString(),
                  app_name: "Editor",
                  window_name: "Recount",
                  browser_url: null,
                  text: "Source",
                  focused: true,
                  device_name: "display-1",
                },
              })),
              pagination: { offset, limit: 500, total: 501 },
            })
          );
        });

        const result = yield* ScreenpipeClient.pipe(
          Effect.flatMap((client) =>
            client.getRecordedActivityEvidence({ start, end })
          ),
          Effect.provide(layer)
        );

        assert.strictEqual(result.observations.length, 501);
        assert.deepStrictEqual(offsets, [0, 500, 0, 500]);
      })
  );
  it.effect(
    "rejects unstable, excessive, and malformed evidence rather than accepting partial coverage",
    () =>
      Effect.gen(function* () {
        const start = Date.parse("2026-10-02T08:00:00Z");
        const end = start + 60_000;

        for (const scenario of ["changed", "limit", "malformed"] as const) {
          let calls = 0;

          const layer = clientLayer(async () => {
            calls += 1;

            return await Promise.resolve(
              Response.json({
                data:
                  scenario === "limit"
                    ? []
                    : [
                        {
                          type: "OCR",
                          content: {
                            frame_id: calls,
                            timestamp:
                              scenario === "malformed"
                                ? "bad"
                                : new Date(start).toISOString(),
                            app_name: "Editor",
                            window_name: "Recount",
                            browser_url: null,
                            text: "Source",
                            focused: true,
                            device_name: "display-1",
                          },
                        },
                      ],
                pagination: {
                  offset: 0,
                  limit: 500,
                  total: scenario === "limit" ? 100_001 : 1,
                },
              })
            );
          });

          const error = yield* ScreenpipeClient.pipe(
            Effect.flatMap((client) =>
              client.getRecordedActivityEvidence({ start, end })
            ),
            Effect.provide(layer),
            Effect.flip
          );

          assert.strictEqual(
            error._tag,
            "desktop/RecordedActivityEvidenceError"
          );

          if ("reason" in error) {
            assert.strictEqual(
              error.reason,
              {
                changed: "evidenceChanged",
                limit: "limitExceeded",
                malformed: "invalidResult",
              }[scenario]
            );
          }
        }
      })
  );
  it.effect(
    "reads and verifies all chronological OCR pages with exclusive bounds and no frame or cloud payloads",
    () =>
      Effect.gen(function* () {
        const start = Date.parse("2026-10-02T08:00:00Z");
        const end = start + 60_000;
        let calls = 0;

        const layer = clientLayer(async (input) => {
          calls += 1;
          const url = new URL(input instanceof Request ? input.url : input);
          assert.strictEqual(url.pathname, "/search");
          assert.strictEqual(url.searchParams.get("include_cloud"), "false");
          assert.strictEqual(url.searchParams.get("include_frames"), "false");
          assert.strictEqual(url.searchParams.get("content_type"), "ocr");

          return await Promise.resolve(
            Response.json({
              data: [end, start].map((timestamp, index) => ({
                type: "OCR",
                content: {
                  frame_id: index,
                  timestamp: new Date(timestamp).toISOString(),
                  app_name: "Editor",
                  window_name: "Recount",
                  browser_url: null,
                  text: "Source",
                  focused: true,
                  device_name: "display-1",
                },
              })),
              pagination: { offset: 0, limit: 500, total: 2 },
            })
          );
        });

        const result = yield* ScreenpipeClient.pipe(
          Effect.flatMap((client) =>
            client.getRecordedActivityEvidence({ start, end })
          ),
          Effect.provide(layer)
        );

        assert.strictEqual(calls, 2);
        assert.deepStrictEqual(
          result.observations.map((e) => e.timestamp),
          [start]
        );
      })
  );

  it("maps HTTP failures to the generic Screenpipe error", async () => {
    const layer = clientLayer(
      async () => await Promise.resolve(new Response(null, { status: 503 }))
    );

    const error = await Effect.runPromise(
      health.pipe(Effect.provide(layer), Effect.flip)
    );

    assert.strictEqual(error._tag, "desktop/ScreenpipeError");
  });
});

const querySummary = (response: Schema.Json) =>
  ScreenpipeClient.pipe(
    Effect.flatMap((client) =>
      client.getRecordedActivitySummary(recordedActivityQuery)
    ),
    Effect.provide(
      clientLayer(async () => await Promise.resolve(Response.json(response)))
    )
  );

describe("activity summary responses", () => {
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
    time_range: encodedRecordedActivityQuery,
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

  const expectedSummary = {
    apps: [
      {
        name: "Calendar",
        firstSeen: "2026-06-09T12:00:00Z",
        lastSeen: "2026-06-09T12:45:00Z",
        frameCount: 80,
        minutes: 30,
      },
    ],
    windows: [
      {
        appName: "Calendar",
        windowName: "Planning",
        browserUrl: "",
        frameCount: 80,
        minutes: 30,
      },
    ],
    timeRange: encodedRecordedActivityQuery,
    estimatedActiveMinutes: 42,
    frameCount: 120,
  } satisfies RecordedActivitySummary;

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

    assert.deepStrictEqual(summary, expectedSummary);
  });

  it("authenticates bounded summary requests and returns only approved screen activity fields", async () => {
    let requestedUrl: string | undefined;

    const layer = clientLayer(async (input, init) => {
      requestedUrl = input instanceof Request ? input.url : String(input);
      assert.strictEqual(
        new Headers(init?.headers).get("Authorization"),
        "Bearer test-screenpipe-key"
      );

      return await Promise.resolve(Response.json(validSummary));
    });

    const summary = await Effect.runPromise(
      ScreenpipeClient.pipe(
        Effect.flatMap((client) =>
          client.getRecordedActivitySummary(recordedActivityQuery)
        )
      ).pipe(Effect.provide(layer))
    );

    assert.deepStrictEqual(summary, expectedSummary);
    assert.ok(requestedUrl !== undefined);
    const url = new URL(requestedUrl);
    assert.strictEqual(url.pathname, "/activity-summary");
    assert.deepStrictEqual(Object.fromEntries(url.searchParams), {
      start_time: encodedRecordedActivityQuery.start,
      end_time: encodedRecordedActivityQuery.end,
      include_guidance: "false",
      include_memories: "false",
      include_recording: "false",
      include_snippets: "false",
    });
  });
});
