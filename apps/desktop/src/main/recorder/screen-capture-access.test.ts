import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import type { desktopCapturer, systemPreferences } from "electron";
import { beforeEach, vi } from "vite-plus/test";

import {
  checkScreenCaptureAccess,
  requestScreenCaptureAccess,
} from "./screen-capture-access.ts";

const native = vi.hoisted(() => ({
  status: vi.fn<typeof systemPreferences.getMediaAccessStatus>(),
  request: vi.fn<typeof desktopCapturer.getSources>(),
}));

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();

  return {
    ...electron,
    systemPreferences: {
      ...electron.systemPreferences,
      getMediaAccessStatus: native.status,
    },
    desktopCapturer: {
      ...electron.desktopCapturer,
      getSources: native.request,
    },
  };
});

describe.skipIf(process.platform !== "darwin")("macOS capture access", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it.effect("background checks fail without initiating consent", () =>
    Effect.gen(function* () {
      native.status.mockReturnValue("denied");
      const error = yield* checkScreenCaptureAccess.pipe(Effect.flip);
      expect(error.reason).toBe("permissionDenied");
      expect(native.request).not.toHaveBeenCalled();
    })
  );

  it.effect(
    "explicit consent rechecks the OS result before allowing capture",
    () =>
      Effect.gen(function* () {
        native.status.mockReturnValue("not-determined");
        native.request.mockImplementation(async () => {
          native.status.mockReturnValue("granted");

          return await Promise.resolve([]);
        });
        yield* requestScreenCaptureAccess;
        expect(native.request).toHaveBeenCalledExactlyOnceWith({
          types: ["screen"],
          thumbnailSize: { width: 0, height: 0 },
          fetchWindowIcons: false,
        });
        native.status.mockReturnValue("denied");
        native.request.mockResolvedValue([]);
        const error = yield* requestScreenCaptureAccess.pipe(Effect.flip);
        expect(error.reason).toBe("permissionDenied");
      })
  );

  it.effect("already granted access requires no consent request", () =>
    Effect.gen(function* () {
      native.status.mockReturnValue("granted");
      yield* checkScreenCaptureAccess;
      yield* requestScreenCaptureAccess;
      expect(native.request).not.toHaveBeenCalled();
    })
  );
});
