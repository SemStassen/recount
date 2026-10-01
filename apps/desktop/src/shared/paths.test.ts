import nodePath from "node:path";

import { NodePath } from "@effect/platform-node";
import { Effect, Path } from "effect";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { desktopProfileDirectory, trackerDataDirectory } from "./paths.ts";

const path = Effect.runSync(Path.Path.pipe(Effect.provide(NodePath.layer)));

describe("desktop directories", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([undefined, ""])(
    "uses separate default profiles when the override is %s",
    (override) => {
      vi.stubEnv("RECOUNT_DESKTOP_DATA_DIR", override);
      const appData = nodePath.resolve("app-data");

      expect(trackerDataDirectory(path, appData)).toBe(
        nodePath.join(appData, "Recount")
      );
      expect(desktopProfileDirectory(appData, "desktop")).toBe(
        nodePath.join(appData, "Recount Dashboard")
      );
      expect(desktopProfileDirectory(appData, "tracker")).toBe(
        nodePath.join(appData, "Recount Tracker")
      );
    }
  );

  it("keeps existing profile names under a configured data directory", () => {
    const directory = nodePath.resolve("custom-data");
    vi.stubEnv("RECOUNT_DESKTOP_DATA_DIR", directory);

    expect(trackerDataDirectory(path, "unused")).toBe(directory);
    expect(desktopProfileDirectory("unused", "desktop")).toBe(
      nodePath.join(directory, "dashboard-profile")
    );
    expect(desktopProfileDirectory("unused", "tracker")).toBe(
      nodePath.join(directory, "electron-profile")
    );
  });
});
