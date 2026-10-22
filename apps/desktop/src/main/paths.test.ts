import nodePath from "node:path";

import * as NodePath from "@effect/platform-node/NodePath";
import { ConfigProvider, Effect, Layer } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { desktopDataDirectory } from "./paths.ts";

const appData = nodePath.resolve("app-data");

function directory(override?: string) {
  return desktopDataDirectory(appData).pipe(
    Effect.provide(
      Layer.merge(
        NodePath.layer,
        ConfigProvider.layer(
          ConfigProvider.fromUnknown(
            override === undefined
              ? {}
              : { RECOUNT_DESKTOP_DATA_DIR: override },
            { preserveEmptyStrings: true }
          )
        )
      )
    ),
    Effect.runSync
  );
}

describe("desktop data directory", () => {
  it("defaults to Recount under the OS app-data directory", () => {
    expect(directory()).toBe(nodePath.join(appData, "Recount"));
  });

  it("uses the configured data directory", () => {
    const configured = nodePath.resolve("custom-data");

    expect(directory(configured)).toBe(configured);
  });

  it("rejects an empty override rather than using the default", () => {
    expect(() => directory("")).toThrow("RECOUNT_DESKTOP_DATA_DIR");
  });
});
