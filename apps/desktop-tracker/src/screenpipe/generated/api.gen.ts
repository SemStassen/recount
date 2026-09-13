/* oxlint-disable unicorn/no-abusive-eslint-disable */
/* oxlint-disable */
// oxfmt-ignore-file
/**
 * Generated from apps/desktop-tracker/src/screenpipe/generated/openapi.json. Do not edit.
 * Run vp run @recount/desktop-tracker#generate-screenpipe-types to regenerate.
 */
export interface paths {
    "/activity-summary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description Rich activity summary for a time range, with optional agent-context fields.
         *
         *     By default returns: app usage, window/tab activity, sampled screen text,
         *     edited files, audio summary, recording health, memories, bounded snippets,
         *     and a `data_status`/`query_status`/`guidance` triple so agents can tell
         *     "nothing was recorded" apart from "query didn't match".
         *
         *     Pass `include_recording=false`, `include_memories=false`,
         *     `include_snippets=false`, or `include_guidance=false` to slim the payload.
         */
        get: operations["get /activity-summary"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/add": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /add"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/archive/configure": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description POST /archive/configure — update retention or disable. */
        post: operations["post /archive/configure"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/archive/init": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description POST /archive/init — initialize the archive system. */
        post: operations["post /archive/init"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/archive/run": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description POST /archive/run — trigger an immediate archive run. */
        post: operations["post /archive/run"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/archive/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description GET /archive/status — return current state. */
        get: operations["get /archive/status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/audio/device/start": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /audio/device/start"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/audio/device/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /audio/device/status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/audio/device/stop": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /audio/device/stop"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/audio/list": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /audio/list"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/audio/start": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /audio/start"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/audio/stop": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /audio/stop"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/data/backup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description Create an atomic SQLite backup via `VACUUM INTO`. Safe to call while
         *     Screenpipe is running — the backup is a consistent snapshot.
         */
        get: operations["get /data/backup"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/data/checkpoint": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Flush the WAL into the main database file, making it safe to copy. */
        post: operations["post /data/checkpoint"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/data/delete-device": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Delete all locally-stored data that was synced from a specific remote device. */
        post: operations["post /data/delete-device"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/data/delete-range": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /data/delete-range"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/data/device-storage": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Get record counts per synced device. */
        get: operations["get /data/device-storage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/data/evict-media": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description POST /data/evict-media — reclaim mp4/wav/jpeg files in a time range
         *     while keeping DB rows intact. Search and timeline still work; playback
         *     for that period shows a "media evicted" placeholder.
         */
        post: operations["post /data/evict-media"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/data/storage-preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description GET /data/storage-preview — estimate disk reclaimable by media eviction
         *     for the given window. Used by the retention confirmation dialog.
         */
        get: operations["get /data/storage-preview"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/elements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Search elements across all frames with optional FTS, time, and app filters. */
        get: operations["get /elements"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/experimental/frames/merge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /experimental/frames/merge"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/experimental/validate/media": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /experimental/validate/media"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description Render a recording to a single MP4 (screen frames + synced audio) via the engine
         *     export core. Pass `meeting_id` (window resolved from the DB) or `start`/`end` for an
         *     arbitrary range. Long-running: the caller should show a progress indicator. Writes to
         *     `output_path` if given, else the data dir's `exports/` folder. This is the HTTP twin of
         *     the `screenpipe export` CLI — same `meeting_id` XOR `start`/`end` contract.
         */
        post: operations["post /export"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/frames/next-valid": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description Find the next frame that has a valid video file on disk.
         *     This allows the frontend to skip directly to a valid frame instead of
         *     trying each frame one-by-one when frames fail to load.
         */
        get: operations["get /frames/next-valid"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/frames/{frame_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /frames/{frame_id}"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/frames/{frame_id}/context": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description Get frame context: accessibility text, tree nodes, and extracted URLs.
         *     Falls back to OCR data for legacy frames without accessibility data.
         */
        get: operations["get /frames/{frame_id}/context"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/frames/{frame_id}/elements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Get all elements for a specific frame (full element tree). */
        get: operations["get /frames/{frame_id}/elements"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/frames/{frame_id}/metadata": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Get frame metadata (timestamp) for deep link navigation. screenpipe://frame/123 → resolve to timestamp. */
        get: operations["get /frames/{frame_id}/metadata"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/frames/{frame_id}/ocr": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description Get OCR text positions with bounding boxes for a specific frame.
         *     Falls back to accessibility tree node bounds when no OCR data exists.
         *     Both OCR and accessibility bounds are normalized to 0-1 relative to the
         *     monitor (full-screen capture), so they align correctly with the screenshot.
         */
        get: operations["get /frames/{frame_id}/ocr"];
        put?: never;
        /**
         * @description Run on-demand OCR on a frame that has no stored bounding boxes.
         *     Loads the snapshot JPEG, runs Apple Vision OCR, stores the result,
         *     and returns the text positions. Subsequent GET requests will hit the
         *     cached DB row. If OCR data already exists, returns it without re-running.
         */
        post: operations["post /frames/{frame_id}/ocr"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/frames/{frame_id}/text": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * @description Get OCR text positions with bounding boxes for a specific frame.
         *     Falls back to accessibility tree node bounds when no OCR data exists.
         *     Both OCR and accessibility bounds are normalized to 0-1 relative to the
         *     monitor (full-screen capture), so they align correctly with the screenshot.
         */
        get: operations["get /frames/{frame_id}/text"];
        put?: never;
        /**
         * @description Run on-demand OCR on a frame that has no stored bounding boxes.
         *     Loads the snapshot JPEG, runs Apple Vision OCR, stores the result,
         *     and returns the text positions. Subsequent GET requests will hit the
         *     cached DB row. If OCR data already exists, returns it without re-running.
         */
        post: operations["post /frames/{frame_id}/text"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /health"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meetings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /meetings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meetings/bulk-delete": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /meetings/bulk-delete"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meetings/merge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /meetings/merge"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meetings/start": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /meetings/start"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meetings/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /meetings/status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meetings/stop": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /meetings/stop"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meetings/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /meetings/{id}"];
        put: operations["put /meetings/{id}"];
        post?: never;
        delete: operations["delete /meetings/{id}"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meetings/{id}/retranscribe": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /meetings/{id}/retranscribe"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meetings/{id}/split": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /meetings/{id}/split"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/meetings/{id}/transcript": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /meetings/{id}/transcript"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/memories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /memories"];
        put?: never;
        post: operations["post /memories"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/memories/sync-external": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description Trigger an immediate sync of `memories` out to every enabled
         *     external destination (Claude Code's CLAUDE.md, Codex's AGENTS.md).
         *
         *     The background scheduler in `external_memory_sync` runs this every
         *     5 minutes; this handler exists so the app's "sync now" button and
         *     `curl`-based debugging don't have to wait for the next tick.
         *
         *     Returns `JsonResponse<Value>` so the per-destination outcome (which
         *     includes `anyhow::Result` via a custom `serialize_with`) doesn't have
         *     to be OaSchema. The OpenAPI spec just reports a generic JSON shape.
         */
        post: operations["post /memories/sync-external"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/memories/tags": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /memories/tags"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/memories/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /memories/{id}"];
        put: operations["put /memories/{id}"];
        post?: never;
        delete: operations["delete /memories/{id}"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/raw_sql": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /raw_sql"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/retention/configure": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description POST /retention/configure — enable/disable local retention, set days. */
        post: operations["post /retention/configure"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/retention/run": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description POST /retention/run — trigger an immediate cleanup run. */
        post: operations["post /retention/run"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/retention/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description GET /retention/status — return current retention state. */
        get: operations["get /retention/status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /search"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/search/keyword": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /search/keyword"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/speakers/delete": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /speakers/delete"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/speakers/hallucination": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /speakers/hallucination"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/speakers/merge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /speakers/merge"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/speakers/reassign": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /speakers/reassign"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/speakers/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /speakers/search"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/speakers/similar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /speakers/similar"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/speakers/undo-reassign": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /speakers/undo-reassign"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/speakers/unnamed": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /speakers/unnamed"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/speakers/update": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /speakers/update"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/connections/pull": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Pull connections manifest from cloud, merge with local, apply locally, then upload merged copy. */
        post: operations["post /sync/connections/pull"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/connections/push": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Push local connections manifest to cloud (merge with remote first). */
        post: operations["post /sync/connections/push"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/download": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Download and import data from other devices. */
        post: operations["post /sync/download"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/init": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Initialize sync at runtime with credentials. */
        post: operations["post /sync/init"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/lock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Lock sync (stop service and clear state). */
        post: operations["post /sync/lock"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/memories/pull": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description POST /sync/memories/pull — download cloud manifest, merge with local,
         *     apply to DB, push merged back. Mirror of `sync_pipes_pull`.
         */
        post: operations["post /sync/memories/pull"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/memories/push": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description POST /sync/memories/push — build local manifest, merge with cloud,
         *     upload merged. Mirror of `sync_pipes_push`.
         */
        post: operations["post /sync/memories/push"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/pipes/pull": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Pull pipe manifest from cloud, merge with local, apply to disk. */
        post: operations["post /sync/pipes/pull"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/pipes/push": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Push local pipe manifest to cloud (merge with remote first). */
        post: operations["post /sync/pipes/push"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Get current sync status. */
        get: operations["get /sync/status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sync/trigger": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description Trigger an immediate sync. */
        post: operations["post /sync/trigger"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/tags/vision/batch": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * @description Batch fetch tags for multiple vision frame IDs.
         *     POST /tags/vision/batch  { "frame_ids": [1, 2, 3] }
         */
        post: operations["post /tags/vision/batch"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/tags/{content_type}/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["post /tags/{content_type}/{id}"];
        delete: operations["delete /tags/{content_type}/{id}"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/vault/lock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description POST /vault/lock */
        post: operations["post /vault/lock"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/vault/setup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description POST /vault/setup */
        post: operations["post /vault/setup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/vault/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description GET /vault/status */
        get: operations["get /vault/status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/vault/unlock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description POST /vault/unlock */
        post: operations["post /vault/unlock"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/vision/list": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get /vision/list"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @description A node from the accessibility tree */
        AccessibilityNode: {
            bounds?: components["schemas"]["AccessibilityNodeBounds"];
            depth: number;
            properties?: Record<string, never> | null;
            role: string;
            text: string;
        };
        /** @description Bounding box for an accessibility node (0-1 normalized to monitor) */
        AccessibilityNodeBounds: {
            height: number;
            left: number;
            top: number;
            width: number;
        };
        ActivityGuidance: {
            next_best_query: string | null;
            searched_endpoints: string[];
        };
        ActivityMemory: {
            content: string;
            created_at: string;
            id: number;
            importance: number;
            source: string;
            tags: string[];
        };
        ActivitySnippet: {
            app_name: string | null;
            source: string;
            speaker: string | null;
            text: string;
            timestamp: string;
            window_name: string | null;
        };
        ActivitySummaryQuery: {
            app_name: string | null;
            /** Format: date-time */
            end_time: string;
            include_guidance: boolean;
            include_memories: boolean;
            include_recording: boolean;
            include_snippets: boolean;
            max_memories: number;
            max_snippet_chars: number;
            max_snippets: number;
            q: string | null;
            /** Format: date-time */
            start_time: string;
        };
        ActivitySummaryResponse: {
            apps: components["schemas"]["AppUsage"][];
            audio_summary: components["schemas"]["AudioSummary"];
            data_status: string;
            edited_files: components["schemas"]["EditedFile"][];
            guidance?: components["schemas"]["ActivityGuidance"];
            key_texts: components["schemas"]["KeyText"][];
            memories?: components["schemas"]["ActivityMemory"][] | null;
            query_status: string;
            recording?: components["schemas"]["RecordingStatus"];
            snippets?: components["schemas"]["ActivitySnippet"][] | null;
            time_range: components["schemas"]["TimeRange"];
            total_active_minutes: number;
            total_frames: number;
            windows: components["schemas"]["WindowActivity"][];
        };
        AddContentData: {
            content_type: string;
            data: components["schemas"]["ContentData"];
        };
        AddContentRequest: {
            content: components["schemas"]["AddContentData"];
            device_name: string;
        };
        AddContentResponse: {
            message: string | null;
            success: boolean;
        };
        AddTagsRequest: {
            tags: string[];
        };
        AddTagsResponse: {
            success: boolean;
        };
        AppUsage: {
            first_seen: string;
            frame_count: number;
            last_seen: string;
            minutes: number;
            name: string;
        };
        ArchiveConfigureRequest: {
            enabled: boolean | null;
            retention_days: number | null;
        };
        ArchiveInitRequest: {
            retention_days: number | null;
            token: string;
        };
        ArchiveInitResponse: {
            machine_id: string;
            success: boolean;
        };
        ArchiveStatusResponse: {
            chunks_uploaded: number;
            enabled: boolean;
            is_uploading: boolean;
            last_cleanup: string | null;
            last_error: string | null;
            media_files_pending: number;
            media_files_uploaded: number;
            pending_count: number;
            retention_days: number;
            storage_limit: number;
            storage_used: number;
            watermark: string | null;
        };
        AudioChunk: {
            file_path: string;
            id: number;
            /** Format: date-time */
            timestamp: string;
        };
        AudioChunksResponse: {
            audio_chunk_id: number;
            end_time: number | null;
            file_path: string;
            start_time: number | null;
            /** Format: date-time */
            timestamp: string;
        };
        AudioContent: {
            chunk_id: number;
            device_name: string;
            device_type: components["schemas"]["DeviceType"];
            end_time: number | null;
            file_path: string;
            meeting_id?: number | null;
            model?: string | null;
            offset_index: number;
            provider?: string | null;
            source?: string | null;
            speaker: components["schemas"]["Speaker"];
            speaker_confidence: number | null;
            speaker_label: string | null;
            speaker_provisional: boolean;
            speaker_source: string | null;
            start_time: number | null;
            tags: string[];
            text: string;
            /** Format: date-time */
            timestamp: string;
            transcription: string;
        };
        AudioDevice: {
            device_type: components["schemas"]["DeviceType"];
            name: string;
        };
        AudioDeviceControlRequest: {
            device_name: string;
        };
        AudioDeviceControlResponse: {
            message: string;
            success: boolean;
        };
        AudioEntry: {
            audio_chunk_id: number;
            audio_file_path: string;
            device_name: string;
            duration_secs: number;
            end_time: number | null;
            is_input: boolean;
            speaker_id: number | null;
            speaker_name: string | null;
            start_time: number | null;
            transcription: string;
        };
        AudioPipelineHealthInfo: {
            audio_devices?: string[] | null;
            audio_level_rms?: number | null;
            avg_speech_ratio: number;
            batch_paused_reason?: string | null;
            chunks_channel_full: number;
            chunks_received?: number | null;
            chunks_sent: number;
            db_inserted: number;
            meeting_app?: string | null;
            meeting_detected?: boolean | null;
            /** Format: date-time */
            oldest_pending_transcription_at?: string | null;
            pending_transcription_segments?: number | null;
            per_device_audio_level_rms?: {
                [key: string]: number;
            } | null;
            process_errors?: number | null;
            segments_batch_processed?: number | null;
            segments_deferred?: number | null;
            stream_timeouts: number;
            total_words: number;
            transcription_errors: number;
            transcription_mode?: string | null;
            transcription_paused?: boolean | null;
            transcriptions_completed: number;
            transcriptions_empty: number;
            uptime_secs: number;
            vad_passed: number;
            vad_passthrough_rate: number;
            vad_rejected: number;
            words_per_minute: number;
        };
        AudioResult: {
            audio_chunk_id: number;
            device_name: string;
            device_type: components["schemas"]["DeviceType"];
            end_time: number | null;
            file_path: string;
            meeting_id: number | null;
            model: string | null;
            offset_index: number;
            provider: string | null;
            source: string | null;
            speaker: components["schemas"]["Speaker"];
            speaker_confidence: number | null;
            speaker_label: string | null;
            speaker_provisional: boolean;
            speaker_source: string | null;
            start_time: number | null;
            tags: string[];
            /** Format: date-time */
            timestamp: string;
            transcription: string;
            transcription_engine: string;
        };
        AudioSegment: {
            device: string;
            speaker: string;
            timestamp: string;
            transcription: string;
        };
        AudioSummary: {
            segment_count: number;
            speakers: components["schemas"]["SpeakerSummary"][];
            top_transcriptions: components["schemas"]["AudioSegment"][];
        };
        AudioTranscription: {
            transcription: string;
            transcription_engine: string;
        };
        BackupQuery: {
            path: string | null;
        };
        BackupResponse: {
            path: string;
            size_bytes: number;
            success: boolean;
        };
        BoundsResponse: {
            height: number;
            left: number;
            top: number;
            width: number;
        };
        BulkDeleteMeetingsRequest: {
            ids: number[];
        };
        CheckpointResponse: {
            busy: boolean;
            checkpointed_pages: number;
            success: boolean;
            wal_pages: number;
        };
        /** @description Metadata about cloud search to include in responses. */
        CloudSearchMetadata: {
            cloudHasRelevantData: boolean;
            cloudQueryHint: string | null;
            cloudSearchAvailable: boolean;
            status: components["schemas"]["CloudStatus"];
        };
        /** @enum {string} */
        CloudStatus: "available" | "disabled" | "not_initialized" | "error";
        /** @description Response from connections sync operations. */
        ConnectionsSyncResponse: {
            actions: string[];
            errors?: string[];
            success: boolean;
        };
        ContentData: {
            app_name: string | null;
            file_path: string;
            ocr_results: components["schemas"]["OCRResult"][] | null;
            tags: string[] | null;
            /** Format: date-time */
            timestamp: string | null;
            window_name: string | null;
        }[] | {
            transcription: string;
            transcription_engine: string;
        };
        ContentItem: {
            content: {
                app_name: string;
                browser_url: string | null;
                device_name: string;
                file_path: string;
                focused: boolean | null;
                frame: string | null;
                frame_id: number;
                frame_name: string | null;
                offset_index: number;
                tags: string[];
                text: string;
                text_source: string | null;
                /** Format: date-time */
                timestamp: string;
                window_name: string;
            };
            /** @enum {string} */
            type: "OCR";
        } | {
            content: {
                chunk_id: number;
                device_name: string;
                device_type: components["schemas"]["DeviceType"];
                end_time: number | null;
                file_path: string;
                meeting_id?: number | null;
                model?: string | null;
                offset_index: number;
                provider?: string | null;
                source?: string | null;
                speaker: components["schemas"]["Speaker"];
                speaker_confidence: number | null;
                speaker_label: string | null;
                speaker_provisional: boolean;
                speaker_source: string | null;
                start_time: number | null;
                tags: string[];
                text: string;
                /** Format: date-time */
                timestamp: string;
                transcription: string;
            };
            /** @enum {string} */
            type: "Audio";
        } | {
            content: {
                app_name: string;
                browser_url: string | null;
                file_path: string;
                frame_name: string | null;
                id: number;
                /** Format: date-time */
                initial_traversal_at: string | null;
                offset_index: number;
                text: string;
                /** Format: date-time */
                timestamp: string;
                window_name: string;
            };
            /** @enum {string} */
            type: "UI";
        } | {
            /** @description User input event content (clicks, keystrokes, clipboard, etc.) */
            content: {
                app_name: string | null;
                browser_url: string | null;
                element_name: string | null;
                element_role: string | null;
                event_type: string;
                frame_id?: number | null;
                id: number;
                key_code: number | null;
                modifiers: number | null;
                text_content: string | null;
                /** Format: date-time */
                timestamp: string;
                window_title: string | null;
                x: number | null;
                y: number | null;
            };
            /** @enum {string} */
            type: "Input";
        } | {
            content: {
                content: string;
                created_at: string;
                id: number;
                importance: number;
                source: string;
                source_context: Record<string, never> | null;
                tags: string[];
                updated_at: string;
            };
            /** @enum {string} */
            type: "Memory";
        };
        /** @enum {string} */
        ContentSource: "Screen" | "Audio";
        /** @enum {string} */
        ContentType: "all" | "ocr" | "audio" | "input" | "accessibility" | "memory";
        CreateMemoryRequest: {
            content: string;
            frame_id: number | null;
            importance: number;
            source: string;
            source_context: Record<string, never> | null;
            tags: string[];
        };
        CustomOcrConfig: {
            api_key: string;
            api_url: string;
            timeout_ms: number;
        };
        DeleteDeviceDataRequest: {
            machine_id: string;
        };
        DeleteSpeakerRequest: {
            id: number;
        };
        DeleteTimeRangeRequest: {
            /** Format: date-time */
            end: string;
            local_only: boolean;
            /** Format: date-time */
            start: string;
        };
        DeleteTimeRangeResponse: {
            accessibility_deleted: number;
            audio_chunks_deleted: number;
            audio_files_deleted: number;
            audio_transcriptions_deleted: number;
            frames_deleted: number;
            ocr_deleted: number;
            ui_events_deleted: number;
            video_chunks_deleted: number;
            video_files_deleted: number;
        };
        DeviceControl: {
            is_paused: boolean;
            is_running: boolean;
        };
        DeviceStatusEntry: {
            is_running: boolean;
            is_user_disabled: boolean;
            name: string;
        };
        DeviceStorageEntry: {
            audio_chunks: number;
            frames: number;
            machine_id: string;
        };
        /** @enum {string} */
        DeviceType: "Input" | "Output";
        EditedFile: {
            frame_count: number;
            path: string;
        };
        /** @description A single screen content element (OCR word/block or accessibility node) */
        Element: {
            bounds: components["schemas"]["ElementBounds"];
            confidence: number | null;
            depth: number;
            frame_id: number;
            id: number;
            on_screen?: boolean | null;
            parent_id: number | null;
            role: string;
            sort_order: number;
            source: components["schemas"]["ElementSource"];
            text: string | null;
        };
        /** @description Normalized bounding box (0-1 relative to window/page) */
        ElementBounds: {
            height: number;
            left: number;
            top: number;
            width: number;
        };
        ElementResponse: {
            bounds: components["schemas"]["BoundsResponse"];
            confidence: number | null;
            depth: number;
            frame_id: number;
            id: number;
            on_screen?: boolean | null;
            parent_id: number | null;
            role: string;
            sort_order: number;
            source: string;
            text: string | null;
        };
        /** @enum {string} */
        ElementSource: "ocr" | "accessibility";
        ElementsListResponse: {
            data: components["schemas"]["ElementResponse"][];
            pagination: components["schemas"]["PaginationResponse"];
        };
        ElementsQuery: {
            app_name: string | null;
            /** Format: date-time */
            end_time: string | null;
            frame_id: number | null;
            limit: number;
            offset: number;
            on_screen: boolean | null;
            q: string | null;
            role: string | null;
            source: string | null;
            /** Format: date-time */
            start_time: string | null;
        };
        EventsQuery: {
            images: boolean | null;
        };
        EvictMediaRequest: {
            /** Format: date-time */
            end: string;
            /** Format: date-time */
            start: string;
        };
        EvictMediaResponse: {
            audio_chunks_evicted: number;
            audio_files_deleted: number;
            bytes_freed: number;
            snapshot_files_deleted: number;
            snapshots_evicted: number;
            video_chunks_evicted: number;
            video_files_deleted: number;
        };
        /**
         * @description Export request: pass `meeting_id` to export a meeting (its window is resolved
         *     from the DB), or `start`/`end` for an arbitrary wall-clock range (`end` defaults
         *     to now). `start`/`end` accept ISO 8601 or relative (`"2h ago"`, `"now"`). Same
         *     `meeting_id` XOR `start`/`end` contract as the `screenpipe export` CLI and the
         *     in-app `export_recording` Tauri command.
         */
        ExportRequest: {
            end: string | null;
            meeting_id: number | null;
            output_path: string | null;
            start: string | null;
        };
        ExportResponse: {
            audio_chunk_count: number;
            duration_secs: number;
            file_size_bytes: number;
            frame_count: number;
            output_path: string;
        };
        FrameContent: {
            app_name: string | null;
            file_path: string;
            ocr_results: components["schemas"]["OCRResult"][] | null;
            tags: string[] | null;
            /** Format: date-time */
            timestamp: string | null;
            window_name: string | null;
        };
        /** @description Response type for frame context endpoint (accessibility-first, OCR fallback) */
        FrameContextResponse: {
            frame_id: number;
            nodes: components["schemas"]["AccessibilityNode"][];
            text: string | null;
            text_source: string;
            urls: string[];
        };
        FrameData: {
            audio_entries: components["schemas"]["AudioEntry"][];
            fps: number;
            frame_id: number;
            machine_id: string | null;
            ocr_entries: components["schemas"]["OCREntry"][];
            offset_index: number;
            /** Format: date-time */
            timestamp: string;
        };
        FrameElementsQuery: {
            source: string | null;
        };
        /** @description Response type for frame metadata (used by deep link navigation) */
        FrameMetadataResponse: {
            frame_id: number;
            /** Format: date-time */
            timestamp: string;
        };
        /** @description Optional query parameter for filtering text positions by search term. */
        FrameTextQuery: {
            query: string | null;
        };
        /** @description Response type for frame OCR data endpoint */
        FrameTextResponse: {
            frame_id: number;
            text_positions: components["schemas"]["TextPosition"][];
        };
        /** @description Query parameters for frame retrieval */
        GetFrameQuery: {
            redact_pii: boolean;
        };
        GetSimilarSpeakersRequest: {
            limit: number;
            speaker_id: number;
        };
        GetTagsBatchRequest: {
            frame_ids: number[];
        };
        GetTagsBatchResponse: {
            tags: {
                [key: string]: string[];
            };
        };
        GetUnnamedSpeakersRequest: {
            limit: number;
            offset: number;
            speaker_ids: number[] | null;
        };
        HealthCheckResponse: {
            accessibility?: components["schemas"]["TreeWalkerSnapshot"];
            audio_db_write_stalled: boolean;
            audio_pipeline?: components["schemas"]["AudioPipelineHealthInfo"];
            audio_status: string;
            device_status_details: string | null;
            drm_content_paused: boolean;
            frame_status: string;
            hostname?: string | null;
            /** Format: date-time */
            last_audio_timestamp: string | null;
            /** Format: date-time */
            last_frame_timestamp: string | null;
            message: string;
            monitors?: string[] | null;
            pipeline?: components["schemas"]["PipelineHealthInfo"];
            pool_stats?: components["schemas"]["PoolHealthInfo"];
            schedule_paused: boolean;
            status: string;
            status_code: number;
            ui_recorder?: components["schemas"]["UiRecorderStatus"];
            verbose_instructions: string | null;
            version?: string | null;
            vision_db_write_stalled: boolean;
        };
        /** @description User input event content (clicks, keystrokes, clipboard, etc.) */
        InputContent: {
            app_name: string | null;
            browser_url: string | null;
            element_name: string | null;
            element_role: string | null;
            event_type: string;
            frame_id?: number | null;
            id: number;
            key_code: number | null;
            modifiers: number | null;
            text_content: string | null;
            /** Format: date-time */
            timestamp: string;
            window_title: string | null;
            x: number | null;
            y: number | null;
        };
        KeyText: {
            app_name: string;
            text: string;
            timestamp: string;
            window_name: string;
        };
        KeywordSearchRequest: {
            app_names: string[] | null;
            /** Format: date-time */
            end_time: string | null;
            fuzzy_match: boolean;
            group: boolean;
            limit: number;
            offset: number;
            order: components["schemas"]["Order"];
            query: string;
            /** Format: date-time */
            start_time: string | null;
        };
        ListDeviceResponse: {
            is_default: boolean;
            name: string;
        };
        ListMeetingsRequest: {
            /** Format: date-time */
            end_time: string | null;
            limit: number;
            offset: number;
            q: string | null;
            /** Format: date-time */
            start_time: string | null;
        };
        ListMemoriesQuery: {
            end_time: string | null;
            limit: number;
            min_importance: number | null;
            offset: number;
            order_by: string | null;
            order_dir: string | null;
            q: string | null;
            source: string | null;
            start_time: string | null;
            tags: string | null;
        };
        LockRequest: {
            password: string;
        };
        MarkAsHallucinationRequest: {
            speaker_id: number;
        };
        MeetingRecord: {
            attendees: string | null;
            created_at: string;
            detection_source: string;
            id: number;
            meeting_app: string;
            meeting_end: string | null;
            meeting_start: string;
            note: string | null;
            title: string | null;
        };
        MeetingRetranscribeRequest: {
            engine: string | null;
            prompt: string | null;
            vocabulary: components["schemas"]["MeetingRetranscribeVocabularyEntry"][] | null;
        };
        MeetingRetranscribeResponse: {
            batches_processed: number;
            chunks_found: number;
            chunks_processed: number;
            engine: string;
            meeting_id: number;
            replaced_segments: number;
            seconds_processed: number;
        };
        MeetingRetranscribeVocabularyEntry: {
            replacement: string | null;
            word: string;
        };
        MeetingStatusResponse: {
            active: boolean;
            activeMeetingId: number | null;
            detectionSource: string | null;
            manual: boolean;
            manualActive: boolean;
            meetingApp: string | null;
            stoppableMeetingId: number | null;
        };
        MeetingTranscriptSegment: {
            audioChunkId: number | null;
            audioFilePath: string | null;
            audioTranscriptionId: number | null;
            capturedAt: string;
            createdAt: string;
            deviceName: string;
            deviceType: string;
            id: number;
            itemId: string;
            meetingId: number;
            model: string | null;
            provider: string;
            source: string;
            speakerId: number | null;
            speakerName: string | null;
            transcript: string;
        };
        MemoriesSyncResponse: {
            actions: string[];
            errors: string[];
            success: boolean;
        };
        MemoryContent: {
            content: string;
            created_at: string;
            id: number;
            importance: number;
            source: string;
            source_context: Record<string, never> | null;
            tags: string[];
            updated_at: string;
        };
        MemoryListItem: {
            content: string;
            created_at: string;
            frame_id: number | null;
            id: number;
            importance: number;
            source: string;
            tags: string[];
            updated_at: string;
        };
        MemoryListResponse: {
            data: components["schemas"]["MemoryListItem"][];
            pagination: components["schemas"]["PaginationInfo"];
        };
        /** @description A persistent memory: fact, preference, decision, or insight. */
        MemoryRecord: {
            content: string;
            created_at: string;
            frame_id: number | null;
            id: number;
            importance: number;
            source: string;
            source_context: string | null;
            tags: string | null;
            updated_at: string;
        };
        MemoryResponse: {
            content: string;
            created_at: string;
            frame_id: number | null;
            id: number;
            importance: number;
            source: string;
            source_context: Record<string, never> | null;
            tags: string[];
            updated_at: string;
        };
        MergeMeetingsRequest: {
            ids: number[];
        };
        MergeSpeakersRequest: {
            speaker_to_keep_id: number;
            speaker_to_merge_id: number;
        };
        MergeVideosRequest: {
            video_paths: string[];
        };
        MergeVideosResponse: {
            video_path: string;
        };
        MonitorInfo: {
            height: number;
            id: number;
            is_default: boolean;
            name: string;
            stable_id: string;
            width: number;
        };
        NextValidFrameQuery: {
            direction: string;
            frame_id: number;
            limit: number;
        };
        /** @description Response for next valid frame endpoint */
        NextValidFrameResponse: {
            frame_id: number;
            skipped_count: number;
            /** Format: date-time */
            timestamp: string;
        };
        OCRContent: {
            app_name: string;
            browser_url: string | null;
            device_name: string;
            file_path: string;
            focused: boolean | null;
            frame: string | null;
            frame_id: number;
            frame_name: string | null;
            offset_index: number;
            tags: string[];
            text: string;
            text_source: string | null;
            /** Format: date-time */
            timestamp: string;
            window_name: string;
        };
        OCREntry: {
            app_name: string;
            browser_url: string | null;
            device_name: string;
            text: string;
            video_file_path: string;
            window_name: string;
        };
        OCRResult: {
            app_name: string;
            browser_url: string | null;
            device_name: string;
            file_path: string;
            focused: boolean | null;
            frame_id: number;
            frame_name: string;
            ocr_engine: string;
            ocr_text: string;
            offset_index: number;
            tags: string[];
            text_json: string;
            text_source: string | null;
            /** Format: date-time */
            timestamp: string;
            window_name: string;
        };
        OcrEngine: {
            Custom: {
                api_key: string;
                api_url: string;
                timeout_ms: number;
            };
        } | ("Unstructured" | "Tesseract" | "WindowsNative" | "AppleNative");
        /** @enum {string} */
        Order: "ascending" | "descending";
        PaginationInfo: {
            limit: number;
            offset: number;
            total: number;
        };
        PaginationQuery: {
            limit: number;
            offset: number;
        };
        PaginationResponse: {
            limit: number;
            offset: number;
            total: number;
        };
        /** @description Response from pipe sync operations. */
        PipeSyncResponse: {
            actions: string[];
            errors?: string[];
            success: boolean;
        };
        PipelineHealthInfo: {
            avg_db_latency_ms: number;
            avg_ocr_latency_ms: number;
            capture_fps_actual: number;
            frame_drop_rate: number;
            frames_captured: number;
            frames_db_written: number;
            frames_dropped: number;
            ocr_cache_hit_rate: number;
            ocr_queue_depth: number;
            pipeline_stall_count: number;
            time_to_first_frame_ms: number | null;
            uptime_secs: number;
            video_queue_depth: number;
        };
        PoolHealthInfo: {
            read_pool_idle: number;
            read_pool_size: number;
            write_pool_idle: number;
            write_pool_size: number;
        };
        RawSqlQuery: {
            query: string;
        };
        ReassignSpeakerRequest: {
            audio_chunk_id: number;
            new_speaker_name: string;
            propagate_similar: boolean;
        };
        ReassignSpeakerResponse: {
            embeddings_moved: number;
            new_speaker_id: number;
            new_speaker_name: string;
            old_assignments: components["schemas"]["SpeakerOldAssignment"][];
            transcriptions_updated: number;
        };
        RecordingStatus: {
            audio_segments_in_range: number;
            frames_in_range: number;
            last_audio_at: string | null;
            last_frame_at: string | null;
            recent_capture: boolean;
        };
        RemoveTagsRequest: {
            tags: string[];
        };
        RemoveTagsResponse: {
            success: boolean;
        };
        RetentionConfigureRequest: {
            enabled: boolean | null;
            mode: components["schemas"]["RetentionMode"];
            retention_days: number | null;
        };
        /** @enum {string} */
        RetentionMode: "media" | "all";
        RetentionStatusResponse: {
            enabled: boolean;
            last_cleanup: string | null;
            last_error: string | null;
            mode: components["schemas"]["RetentionMode"];
            retention_days: number;
            total_deleted: number;
        };
        SearchMatch: {
            app_name: string;
            confidence: number;
            frame_id: number;
            text: string;
            text_positions: components["schemas"]["TextPosition"][];
            text_source: string | null;
            /** Format: date-time */
            timestamp: string;
            url: string;
            window_name: string;
        };
        SearchMatchGroup: {
            end_time: string;
            frame_ids: number[];
            group_size: number;
            representative: components["schemas"]["SearchMatch"];
            start_time: string;
        };
        SearchQuery: {
            app_name: string | null;
            browser_url: string | null;
            content_type: components["schemas"]["ContentType"];
            device_name: string | null;
            /** Format: date-time */
            end_time: string | null;
            filter_pii: boolean;
            focused: boolean | null;
            frame_name: string | null;
            include_cloud: boolean;
            include_frames: boolean;
            limit: number;
            machine_id: string | null;
            max_content_length: number | null;
            max_length: number | null;
            min_length: number | null;
            offset: number;
            on_screen: boolean | null;
            q: string | null;
            speaker_ids: number[] | null;
            speaker_name: string | null;
            /** Format: date-time */
            start_time: string | null;
            tags: string[] | null;
            window_name: string | null;
        };
        SearchResponse: {
            cloud?: components["schemas"]["CloudSearchMetadata"];
            data: components["schemas"]["ContentItem"][];
            pagination: components["schemas"]["PaginationInfo"];
        };
        SearchResult: {
            OCR: {
                app_name: string;
                browser_url: string | null;
                device_name: string;
                file_path: string;
                focused: boolean | null;
                frame_id: number;
                frame_name: string;
                ocr_engine: string;
                ocr_text: string;
                offset_index: number;
                tags: string[];
                text_json: string;
                text_source: string | null;
                /** Format: date-time */
                timestamp: string;
                window_name: string;
            };
        } | {
            Audio: {
                audio_chunk_id: number;
                device_name: string;
                device_type: components["schemas"]["DeviceType"];
                end_time: number | null;
                file_path: string;
                meeting_id: number | null;
                model: string | null;
                offset_index: number;
                provider: string | null;
                source: string | null;
                speaker: components["schemas"]["Speaker"];
                speaker_confidence: number | null;
                speaker_label: string | null;
                speaker_provisional: boolean;
                speaker_source: string | null;
                start_time: number | null;
                tags: string[];
                /** Format: date-time */
                timestamp: string;
                transcription: string;
                transcription_engine: string;
            };
        } | {
            UI: {
                app_name: string;
                browser_url: string | null;
                file_path: string;
                frame_name: string | null;
                id: number;
                /** Format: date-time */
                initial_traversal_at: string | null;
                offset_index: number;
                text: string;
                /** Format: date-time */
                timestamp: string;
                window_name: string;
            };
        } | {
            /** @description A UI input event stored in the database */
            Input: {
                app_name: string | null;
                app_pid: number | null;
                browser_url: string | null;
                button: number | null;
                click_count: number | null;
                delta_x: number | null;
                delta_y: number | null;
                element: components["schemas"]["UiElementContext"];
                event_type: components["schemas"]["UiEventType"];
                frame_id: number | null;
                id: number;
                key_code: number | null;
                modifiers: number | null;
                relative_ms: number;
                session_id: string | null;
                text_content: string | null;
                text_length: number | null;
                /** Format: date-time */
                timestamp: string;
                window_title: string | null;
                x: number | null;
                y: number | null;
            };
        } | {
            /** @description A persistent memory: fact, preference, decision, or insight. */
            Memory: {
                content: string;
                created_at: string;
                frame_id: number | null;
                id: number;
                importance: number;
                source: string;
                source_context: string | null;
                tags: string | null;
                updated_at: string;
            };
        };
        SearchSpeakersRequest: {
            name: string | null;
        };
        SetupRequest: {
            password: string;
        };
        Speaker: {
            id: number;
            metadata: string;
            name: string;
        };
        SpeakerOldAssignment: {
            old_speaker_id: number;
            transcription_id: number;
        };
        SpeakerSummary: {
            name: string;
            segment_count: number;
        };
        SplitMeetingRequest: {
            at: string;
        };
        SplitMeetingResponse: {
            after: components["schemas"]["MeetingRecord"];
            before: components["schemas"]["MeetingRecord"];
        };
        StartMeetingRequest: {
            app: string | null;
            attendees: string | null;
            id: number | null;
            title: string | null;
        };
        StopMeetingRequest: {
            append_typed_text: boolean;
            id: number | null;
        };
        StoragePreviewQuery: {
            /** Format: date-time */
            end: string | null;
            older_than_days: number | null;
            /** Format: date-time */
            start: string | null;
        };
        StoragePreviewResponse: {
            bytes: number;
            file_count: number;
        };
        /** @description Request to download data from other devices. */
        SyncDownloadRequest: {
            hours: number;
        };
        /** @description Response from download operation. */
        SyncDownloadResponse: {
            blobs_downloaded: number;
            records_imported: number;
            success: boolean;
        };
        /** @description Request to initialize sync at runtime. */
        SyncInitRequest: {
            machine_id: string | null;
            password: string;
            sync_interval_secs: number | null;
            token: string;
        };
        /** @description Response from sync initialization. */
        SyncInitResponse: {
            is_new_user: boolean;
            machine_id: string;
            success: boolean;
        };
        /** @description Response for sync status. */
        SyncStatusResponse: {
            enabled: boolean;
            is_syncing: boolean;
            last_download_at: string | null;
            last_error: string | null;
            last_sync: string | null;
            machine_id: string | null;
        };
        /** @enum {string} */
        TagContentType: "vision" | "audio";
        TextBounds: {
            height: number;
            left: number;
            top: number;
            width: number;
        };
        TextPosition: {
            bounds: components["schemas"]["TextBounds"];
            confidence: number;
            text: string;
        };
        TimeRange: {
            end: string;
            start: string;
        };
        TimeSeriesChunk: {
            /** Format: date-time */
            end_time: string;
            frames: components["schemas"]["FrameData"][];
            /** Format: date-time */
            start_time: string;
        };
        /** @description Point-in-time snapshot of tree walker health metrics (no private data). */
        TreeWalkerSnapshot: {
            avg_nodes_per_walk: number;
            avg_walk_duration_ms: number;
            max_depth_reached: number;
            max_walk_duration_ms: number;
            total_text_chars: number;
            truncation_rate: number;
            walks_deduped: number;
            walks_empty: number;
            walks_error: number;
            walks_stored: number;
            walks_total: number;
            walks_truncated: number;
            walks_truncated_max_nodes: number;
            walks_truncated_timeout: number;
        };
        UiContent: {
            app_name: string;
            browser_url: string | null;
            file_path: string;
            frame_name: string | null;
            id: number;
            /** Format: date-time */
            initial_traversal_at: string | null;
            offset_index: number;
            text: string;
            /** Format: date-time */
            timestamp: string;
            window_name: string;
        };
        /** @description Element context from accessibility APIs */
        UiElementContext: {
            automation_id: string | null;
            bounds: string | null;
            description: string | null;
            name: string | null;
            role: string | null;
            value: string | null;
        };
        /** @description A UI input event stored in the database */
        UiEventRecord: {
            app_name: string | null;
            app_pid: number | null;
            browser_url: string | null;
            button: number | null;
            click_count: number | null;
            delta_x: number | null;
            delta_y: number | null;
            element: components["schemas"]["UiElementContext"];
            event_type: components["schemas"]["UiEventType"];
            frame_id: number | null;
            id: number;
            key_code: number | null;
            modifiers: number | null;
            relative_ms: number;
            session_id: string | null;
            text_content: string | null;
            text_length: number | null;
            /** Format: date-time */
            timestamp: string;
            window_title: string | null;
            x: number | null;
            y: number | null;
        };
        /** @enum {string} */
        UiEventType: "click" | "move" | "scroll" | "key" | "text" | "app_switch" | "window_focus" | "clipboard";
        /** @enum {string} */
        UiRecorderMode: "off" | "full" | "reduced";
        /**
         * @description Point-in-time status of the UI recorder. Exposed on `/health` so users
         *     can tell whether input/clipboard capture is actually running — distinct
         *     failure modes (config off, permissions denied, recorder errored) all
         *     look the same from the DB ("ui_events stopped writing") but are very
         *     different to recover from.
         *
         *     `mode` is the at-a-glance summary; `input_tap_running` /
         *     `app_events_running` give the per-modality detail underneath it.
         */
        UiRecorderStatus: {
            app_events_running: boolean;
            clipboard_capture: boolean;
            configured: boolean;
            events_inserted: number;
            input_tap_running: boolean;
            /** Format: date-time */
            last_event_at: string | null;
            mode: components["schemas"]["UiRecorderMode"];
            running: boolean;
        };
        UndoSpeakerReassignRequest: {
            old_assignments: components["schemas"]["SpeakerOldAssignment"][];
        };
        UndoSpeakerReassignResponse: {
            restored: number;
        };
        UnlockRequest: {
            password: string;
        };
        UpdateMeetingRequest: {
            attendees: string | null;
            meeting_app: string | null;
            meeting_end: string | null;
            meeting_start: string | null;
            note: string | null;
            title: string | null;
        };
        UpdateMemoryRequest: {
            content: string | null;
            importance: number | null;
            source_context: Record<string, never> | null;
            tags: string[] | null;
        };
        UpdateSpeakerRequest: {
            id: number;
            metadata: string | null;
            name: string | null;
        };
        ValidateMediaParams: {
            file_path: string;
        };
        VideoMetadata: {
            /** Format: date-time */
            creation_time: string;
            device_name: string | null;
            duration: number;
            fps: number;
            name: string | null;
        };
        WindowActivity: {
            app_name: string;
            browser_url: string;
            frame_count: number;
            minutes: number;
            window_name: string;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    "get /activity-summary": {
        parameters: {
            query?: {
                start_time?: string;
                end_time?: string;
                app_name?: string | null;
                q?: string | null;
                include_recording?: boolean;
                include_memories?: boolean;
                include_snippets?: boolean;
                include_guidance?: boolean;
                max_snippets?: number;
                max_snippet_chars?: number;
                max_memories?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ActivitySummaryResponse"];
                };
            };
        };
    };
    "post /add": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddContentRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddContentResponse"];
                };
            };
        };
    };
    "post /archive/configure": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ArchiveConfigureRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /archive/init": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ArchiveInitRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ArchiveInitResponse"];
                };
            };
        };
    };
    "post /archive/run": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "get /archive/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ArchiveStatusResponse"];
                };
            };
        };
    };
    "post /audio/device/start": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AudioDeviceControlRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AudioDeviceControlResponse"];
                };
            };
        };
    };
    "get /audio/device/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DeviceStatusEntry"][];
                };
            };
        };
    };
    "post /audio/device/stop": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AudioDeviceControlRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AudioDeviceControlResponse"];
                };
            };
        };
    };
    "get /audio/list": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ListDeviceResponse"][];
                };
            };
        };
    };
    "post /audio/start": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
    "post /audio/stop": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
    "get /data/backup": {
        parameters: {
            query?: {
                path?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BackupResponse"];
                };
            };
        };
    };
    "post /data/checkpoint": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CheckpointResponse"];
                };
            };
        };
    };
    "post /data/delete-device": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DeleteDeviceDataRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DeleteTimeRangeResponse"];
                };
            };
        };
    };
    "post /data/delete-range": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DeleteTimeRangeRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DeleteTimeRangeResponse"];
                };
            };
        };
    };
    "get /data/device-storage": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DeviceStorageEntry"][];
                };
            };
        };
    };
    "post /data/evict-media": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EvictMediaRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EvictMediaResponse"];
                };
            };
        };
    };
    "get /data/storage-preview": {
        parameters: {
            query?: {
                older_than_days?: number | null;
                start?: string | null;
                end?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StoragePreviewResponse"];
                };
            };
        };
    };
    "get /elements": {
        parameters: {
            query?: {
                q?: string | null;
                frame_id?: number | null;
                source?: string | null;
                role?: string | null;
                start_time?: string | null;
                end_time?: string | null;
                app_name?: string | null;
                on_screen?: boolean | null;
                limit?: number;
                offset?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ElementsListResponse"];
                };
            };
        };
    };
    "post /experimental/frames/merge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MergeVideosRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MergeVideosResponse"];
                };
            };
        };
    };
    "get /experimental/validate/media": {
        parameters: {
            query?: {
                file_path?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ExportRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ExportResponse"];
                };
            };
        };
    };
    "get /frames/next-valid": {
        parameters: {
            query?: {
                frame_id?: number;
                direction?: string;
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NextValidFrameResponse"];
                };
            };
        };
    };
    "get /frames/{frame_id}": {
        parameters: {
            query?: {
                redact_pii?: boolean;
            };
            header?: never;
            path: {
                frame_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
    "get /frames/{frame_id}/context": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                frame_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FrameContextResponse"];
                };
            };
        };
    };
    "get /frames/{frame_id}/elements": {
        parameters: {
            query?: {
                source?: string | null;
            };
            header?: never;
            path: {
                frame_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ElementsListResponse"];
                };
            };
        };
    };
    "get /frames/{frame_id}/metadata": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                frame_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FrameMetadataResponse"];
                };
            };
        };
    };
    "get /frames/{frame_id}/ocr": {
        parameters: {
            query?: {
                query?: string | null;
            };
            header?: never;
            path: {
                frame_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FrameTextResponse"];
                };
            };
        };
    };
    "post /frames/{frame_id}/ocr": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                frame_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FrameTextResponse"];
                };
            };
        };
    };
    "get /frames/{frame_id}/text": {
        parameters: {
            query?: {
                query?: string | null;
            };
            header?: never;
            path: {
                frame_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FrameTextResponse"];
                };
            };
        };
    };
    "post /frames/{frame_id}/text": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                frame_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FrameTextResponse"];
                };
            };
        };
    };
    "get /health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HealthCheckResponse"];
                };
            };
        };
    };
    "get /meetings": {
        parameters: {
            query?: {
                start_time?: string | null;
                end_time?: string | null;
                limit?: number;
                offset?: number;
                q?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeetingRecord"][];
                };
            };
        };
    };
    "post /meetings/bulk-delete": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BulkDeleteMeetingsRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /meetings/merge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MergeMeetingsRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeetingRecord"];
                };
            };
        };
    };
    "post /meetings/start": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StartMeetingRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeetingRecord"];
                };
            };
        };
    };
    "get /meetings/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeetingStatusResponse"];
                };
            };
        };
    };
    "post /meetings/stop": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StopMeetingRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeetingRecord"];
                };
            };
        };
    };
    "get /meetings/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeetingRecord"];
                };
            };
        };
    };
    "put /meetings/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateMeetingRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeetingRecord"];
                };
            };
        };
    };
    "delete /meetings/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /meetings/{id}/retranscribe": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MeetingRetranscribeRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeetingRetranscribeResponse"];
                };
            };
        };
    };
    "post /meetings/{id}/split": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SplitMeetingRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SplitMeetingResponse"];
                };
            };
        };
    };
    "get /meetings/{id}/transcript": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeetingTranscriptSegment"][];
                };
            };
        };
    };
    "get /memories": {
        parameters: {
            query?: {
                q?: string | null;
                source?: string | null;
                tags?: string | null;
                min_importance?: number | null;
                start_time?: string | null;
                end_time?: string | null;
                limit?: number;
                offset?: number;
                order_by?: string | null;
                order_dir?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemoryListResponse"];
                };
            };
        };
    };
    "post /memories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateMemoryRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemoryResponse"];
                };
            };
        };
    };
    "post /memories/sync-external": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "get /memories/tags": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string[];
                };
            };
        };
    };
    "get /memories/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemoryResponse"];
                };
            };
        };
    };
    "put /memories/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateMemoryRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemoryResponse"];
                };
            };
        };
    };
    "delete /memories/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /raw_sql": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RawSqlQuery"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /retention/configure": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RetentionConfigureRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /retention/run": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "get /retention/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RetentionStatusResponse"];
                };
            };
        };
    };
    "get /search": {
        parameters: {
            query?: {
                q?: string | null;
                limit?: number;
                offset?: number;
                content_type?: components["schemas"]["ContentType"];
                start_time?: string | null;
                end_time?: string | null;
                app_name?: string | null;
                window_name?: string | null;
                frame_name?: string | null;
                include_frames?: boolean;
                min_length?: number | null;
                max_length?: number | null;
                speaker_ids?: number[] | null;
                focused?: boolean | null;
                on_screen?: boolean | null;
                browser_url?: string | null;
                speaker_name?: string | null;
                include_cloud?: boolean;
                max_content_length?: number | null;
                device_name?: string | null;
                machine_id?: string | null;
                filter_pii?: boolean;
                tags?: string[] | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SearchResponse"];
                };
            };
        };
    };
    "get /search/keyword": {
        parameters: {
            query?: {
                query?: string;
                limit?: number;
                offset?: number;
                start_time?: string | null;
                end_time?: string | null;
                fuzzy_match?: boolean;
                order?: components["schemas"]["Order"];
                app_names?: string[] | null;
                group?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /speakers/delete": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DeleteSpeakerRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /speakers/hallucination": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MarkAsHallucinationRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /speakers/merge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MergeSpeakersRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /speakers/reassign": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReassignSpeakerRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReassignSpeakerResponse"];
                };
            };
        };
    };
    "get /speakers/search": {
        parameters: {
            query?: {
                name?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Speaker"][];
                };
            };
        };
    };
    "get /speakers/similar": {
        parameters: {
            query?: {
                speaker_id?: number;
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Speaker"][];
                };
            };
        };
    };
    "post /speakers/undo-reassign": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UndoSpeakerReassignRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UndoSpeakerReassignResponse"];
                };
            };
        };
    };
    "get /speakers/unnamed": {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
                speaker_ids?: number[] | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Speaker"][];
                };
            };
        };
    };
    "post /speakers/update": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateSpeakerRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Speaker"];
                };
            };
        };
    };
    "post /sync/connections/pull": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectionsSyncResponse"];
                };
            };
        };
    };
    "post /sync/connections/push": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectionsSyncResponse"];
                };
            };
        };
    };
    "post /sync/download": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SyncDownloadRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SyncDownloadResponse"];
                };
            };
        };
    };
    "post /sync/init": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SyncInitRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SyncInitResponse"];
                };
            };
        };
    };
    "post /sync/lock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /sync/memories/pull": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemoriesSyncResponse"];
                };
            };
        };
    };
    "post /sync/memories/push": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MemoriesSyncResponse"];
                };
            };
        };
    };
    "post /sync/pipes/pull": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PipeSyncResponse"];
                };
            };
        };
    };
    "post /sync/pipes/push": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PipeSyncResponse"];
                };
            };
        };
    };
    "get /sync/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SyncStatusResponse"];
                };
            };
        };
    };
    "post /sync/trigger": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /tags/vision/batch": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GetTagsBatchRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GetTagsBatchResponse"];
                };
            };
        };
    };
    "post /tags/{content_type}/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                content_type: string;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddTagsRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddTagsResponse"];
                };
            };
        };
    };
    "delete /tags/{content_type}/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                content_type: string;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RemoveTagsRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RemoveTagsResponse"];
                };
            };
        };
    };
    "post /vault/lock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LockRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /vault/setup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetupRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "get /vault/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "post /vault/unlock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UnlockRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, never>;
                };
            };
        };
    };
    "get /vision/list": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MonitorInfo"][];
                };
            };
        };
    };
}
