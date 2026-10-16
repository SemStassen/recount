import nodePath from "node:path";

import * as NodePath from "@effect/platform-node/NodePath";
import { ConfigProvider, Effect, Layer } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { desktopProfileDirectory, recorderDataDirectory } from "./paths.ts";

const appData = nodePath.resolve("app-data");

function directories(override?: string) {
  return Effect.all({
    data: recorderDataDirectory(appData),
    application: desktopProfileDirectory(appData, "application"),
    recorder: desktopProfileDirectory(appData, "recorder"),
  }).pipe(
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

describe("desktop directories", () => {
  it("uses separate default data and profile directories", () => {
    expect(directories()).toStrictEqual({
      data: nodePath.join(appData, "Recount"),
      application: nodePath.join(appData, "Recount Application"),
      recorder: nodePath.join(appData, "Recount Recorder"),
    });
  });

  it("places role-specific profiles under the configured data directory", () => {
    const directory = nodePath.resolve("custom-data");

    expect(directories(directory)).toStrictEqual({
      data: directory,
      application: nodePath.join(directory, "application-profile"),
      recorder: nodePath.join(directory, "recorder-profile"),
    });
  });

  it("rejects an empty override rather than using the default", () => {
    expect(() => directories("")).toThrow("RECOUNT_DESKTOP_DATA_DIR");
  });
});
