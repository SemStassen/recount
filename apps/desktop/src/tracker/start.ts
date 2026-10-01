import nodePath from "node:path";
import { pathToFileURL } from "node:url";

import { Predicate, Schema } from "effect";
import { app } from "electron";

import type * as TrackerRuntime from "./main.ts";

const trackerModuleSchema = Schema.Struct({
  startTracker: Schema.declare<typeof TrackerRuntime.startTracker>(
    (value): value is typeof TrackerRuntime.startTracker =>
      Predicate.isFunction(value)
  ),
});

/** Load the separately built tracker only when this process selects tracker mode. */
export const startTracker = async () => {
  const entry = pathToFileURL(
    nodePath.join(app.getAppPath(), "dist-tracker/main.js")
  );

  // Keep the separate tracker build out of the desktop main process bundle.
  // ast-grep-ignore: no-dynamic-import
  const loaded: unknown = await import(/* @vite-ignore */ entry.href);
  const tracker = Schema.decodeUnknownSync(trackerModuleSchema)(loaded);

  tracker.startTracker();
};
