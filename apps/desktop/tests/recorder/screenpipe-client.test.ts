import { assert, describe, expect, it } from "@effect/vitest";
import type { RecordedActivitySummary } from "@recount/app-ui/host";
import type { Schema } from "effect";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";

import { ScreenpipeClient } from "../../src/recorder/screenpipe/client.ts";
import { evidenceLimits } from "../../src/recorder/screenpipe/recorded-activity-evidence.ts";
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
  Effect.flatMap((client) => client.getHealth)
);

describe(ScreenpipeClient, () => {
  it.effect(
    "requests native permission prompts only for an explicit capture start",
    () =>
      Effect.gen(function* () {
        for (const [enabled, requestPermissions] of [
          [true, true],
          [true, false],
          [false, true],
        ] as const) {
          yield* ScreenpipeClient.pipe(
            Effect.flatMap((client) =>
              client.setCaptureEnabled(enabled, requestPermissions)
            ),
            Effect.provide(
              clientLayer(async (input, init) => {
                const url = new URL(
                  input instanceof Request ? input.url : input
                );

                expect(url.pathname).toBe("/capture");
                expect(init?.method).toBe("POST");
                expect(new Headers(init?.headers).get("Authorization")).toBe(
                  "Bearer test-screenpipe-key"
                );
                await expect(new Response(init?.body).text()).resolves.toBe(
                  JSON.stringify({
                    enabled,
                    request_permissions: enabled && requestPermissions,
                  })
                );

                return await Promise.resolve(Response.json({ enabled }));
              })
            )
          );
        }
      })
  );

  it.effect(
    "pages through a multi-day interval rather than silently keeping only the first page",
    () =>
      Effect.gen(function* () {
        const start = Date.parse("2026-10-02T08:00:00Z");
        const end = start + 3 * 86_400_000;
        const total = evidenceLimits.pageSize + 1;
        const offsets: Array<number> = [];

        const layer = clientLayer(async (input) => {
          const url = new URL(input instanceof Request ? input.url : input);
          expect(url.searchParams.get("start_time")).toBe(
            new Date(start).toISOString()
          );
          expect(url.searchParams.get("end_time")).toBe(
            new Date(end).toISOString()
          );
          const offset = Number(url.searchParams.get("offset"));
          offsets.push(offset);
          const size = Math.min(evidenceLimits.pageSize, total - offset);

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
              pagination: { offset, limit: evidenceLimits.pageSize, total },
            })
          );
        });

        const result = yield* ScreenpipeClient.pipe(
          Effect.flatMap((client) =>
            client.getRecordedActivityEvidence({ start, end })
          ),
          Effect.provide(layer)
        );

        expect(result.observations).toHaveLength(total);
        // Both complete reads must visit the second page to verify stability.
        expect(offsets).toStrictEqual([
          0,
          evidenceLimits.pageSize,
          0,
          evidenceLimits.pageSize,
        ]);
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
                  limit: evidenceLimits.pageSize,
                  total: scenario === "limit" ? evidenceLimits.records + 1 : 1,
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

          expect(error._tag).toBe("desktop/RecordedActivityEvidenceError");

          if ("reason" in error) {
            expect(error.reason).toBe(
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
          expect(url.pathname).toBe("/search");
          expect(url.searchParams.get("include_cloud")).toBe("false");
          expect(url.searchParams.get("include_frames")).toBe("false");
          expect(url.searchParams.get("content_type")).toBe("ocr");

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
              pagination: {
                offset: 0,
                limit: evidenceLimits.pageSize,
                total: 2,
              },
            })
          );
        });

        const result = yield* ScreenpipeClient.pipe(
          Effect.flatMap((client) =>
            client.getRecordedActivityEvidence({ start, end })
          ),
          Effect.provide(layer)
        );

        expect(calls).toBe(2);
        expect(result.observations.map((e) => e.timestamp)).toStrictEqual([
          start,
        ]);
      })
  );

  it.effect(
    "checks visual readiness without requiring intentionally disabled audio",
    () =>
      Effect.gen(function* () {
        const ready = ScreenpipeClient.pipe(
          Effect.flatMap((client) => client.checkCaptureReady)
        );

        yield* ready.pipe(
          Effect.provide(
            clientLayer(
              async () =>
                await Promise.resolve(
                  Response.json({
                    frame_status: "ok",
                    vision_db_write_stalled: true,
                    audio_status: "disabled",
                  })
                )
            )
          )
        );

        for (const body of [
          {
            frame_status: "not_started",
            vision_db_write_stalled: false,
            status_code: 503,
          },
          { frame_status: "stale", vision_db_write_stalled: false },
          {},
        ]) {
          const error = yield* ready.pipe(
            Effect.provide(
              clientLayer(
                async () => await Promise.resolve(Response.json(body))
              )
            ),
            Effect.flip
          );

          expect(error._tag).toBe("desktop/ScreenpipeError");
        }
      })
  );

  it.effect("decodes capture health from a degraded HTTP response", () =>
    Effect.gen(function* () {
      const result = yield* health.pipe(
        Effect.provide(
          clientLayer(
            async () =>
              await Promise.resolve(
                Response.json(
                  { frame_status: "stale", vision_db_write_stalled: false },
                  { status: 503 }
                )
              )
          )
        )
      );

      expect(result.frame_status).toBe("stale");
    })
  );

  it("maps HTTP failures to the generic Screenpipe error", async () => {
    const layer = clientLayer(
      async () => await Promise.resolve(new Response(null, { status: 503 }))
    );

    const error = await Effect.runPromise(
      health.pipe(Effect.provide(layer), Effect.flip)
    );

    expect(error._tag).toBe("desktop/ScreenpipeError");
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
  } satisfies Schema.Json;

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

  it("rejects a response that does not match the runtime decoder", async () => {
    const error = await Effect.runPromise(
      querySummary({ ...validSummary, total_frames: "120" }).pipe(Effect.flip)
    );

    expect(error._tag).toBe("desktop/ScreenpipeError");
  });

  it("accepts nullable optional collections", async () => {
    const summary = await Effect.runPromise(
      querySummary({
        ...validSummary,
        memories: null,
        snippets: null,
      })
    );

    expect(summary).toStrictEqual(expectedSummary);
  });

  it("authenticates bounded summary requests and returns only approved screen activity fields", async () => {
    let requestedUrl: string | undefined;

    const layer = clientLayer(async (input, init) => {
      requestedUrl = input instanceof Request ? input.url : String(input);
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        "Bearer test-screenpipe-key"
      );

      return await Promise.resolve(Response.json(validSummary));
    });

    const summary = await Effect.runPromise(
      ScreenpipeClient.pipe(
        Effect.flatMap((client) =>
          client.getRecordedActivitySummary(recordedActivityQuery)
        ),
        Effect.provide(layer)
      )
    );

    expect(summary).toStrictEqual(expectedSummary);
    assert.ok(requestedUrl !== undefined);
    const url = new URL(requestedUrl);
    expect(url.pathname).toBe("/activity-summary");
    expect(Object.fromEntries(url.searchParams)).toStrictEqual({
      start_time: encodedRecordedActivityQuery.start,
      end_time: encodedRecordedActivityQuery.end,
      include_guidance: "false",
      include_memories: "false",
      include_recording: "false",
      include_snippets: "false",
    });
  });
});
