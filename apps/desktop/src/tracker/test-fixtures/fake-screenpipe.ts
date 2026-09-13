#!/usr/bin/env bun

import { appendFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const args = process.argv.slice(2);
const port = Number(args[args.indexOf("--port") + 1]);
const dataDirectory = args[args.indexOf("--data-dir") + 1];
const startsPath =
  dataDirectory === undefined
    ? undefined
    : path.join(dataDirectory, "..", "collector-starts.txt");

if (startsPath !== undefined && startsPath !== "") {
  await appendFile(startsPath, `${process.pid}\n`);
}

const server = http.createServer((request, response) => {
  if (
    request.headers.authorization !== `Bearer ${process.env.SCREENPIPE_API_KEY}`
  ) {
    response.writeHead(401).end();
    return;
  }
  response.setHeader("content-type", "application/json");
  response.end(
    JSON.stringify(
      request.url?.startsWith("/activity-summary") === true
        ? {
            apps: [],
            audio_summary: {
              segment_count: 0,
              speakers: [],
              top_transcriptions: [],
            },
            data_status: "complete",
            edited_files: [],
            key_texts: [],
            query_status: "complete",
            time_range: {
              start: "2026-06-09T12:00:00Z",
              end: "2026-06-09T13:00:00Z",
            },
            total_active_minutes: 0,
            total_frames: 0,
            windows: [],
          }
        : {}
    )
  );
});

server.listen(port, "127.0.0.1");

const stop = () => {
  server.close(() => {
    process.exit(0);
  });
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
