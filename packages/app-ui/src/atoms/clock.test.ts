import { DateTime } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  clockOffsetMillisAtom,
  nowEpochSecondsAtom,
  nowUtcMinuteAtom,
  nowUtcAtom,
} from "./clock.ts";

describe("app clock", () => {
  it("advances shifted time across projections and restores system time", () => {
    const systemNow = DateTime.makeUnsafe("2026-10-09T10:15:42.123Z");
    const appNow = DateTime.makeUnsafe("2028-02-29T11:00:17.456Z");

    const systemClock = vi
      .spyOn(Date, "now")
      .mockReturnValue(systemNow.epochMilliseconds);

    const registry = AtomRegistry.make();

    try {
      expect(registry.get(nowUtcAtom)).toStrictEqual(systemNow);
      registry.set(
        clockOffsetMillisAtom,
        appNow.epochMilliseconds - systemNow.epochMilliseconds
      );
      expect(registry.get(nowUtcAtom)).toStrictEqual(appNow);
      systemClock.mockReturnValue(systemNow.epochMilliseconds + 60_000);
      registry.refresh(nowUtcAtom);

      const advancedNow = DateTime.makeUnsafe(
        appNow.epochMilliseconds + 60_000
      );

      expect(registry.get(nowUtcAtom)).toStrictEqual(advancedNow);
      expect(registry.get(nowEpochSecondsAtom)).toBe(
        Math.floor(advancedNow.epochMilliseconds / 1000)
      );
      expect(registry.get(nowUtcMinuteAtom)).toStrictEqual(
        DateTime.startOf(advancedNow, "minute")
      );
      registry.set(clockOffsetMillisAtom, 0);
      expect(registry.get(nowUtcAtom).epochMilliseconds).toBe(
        systemNow.epochMilliseconds + 60_000
      );
    } finally {
      registry.dispose();
      systemClock.mockRestore();
    }
  });
});
