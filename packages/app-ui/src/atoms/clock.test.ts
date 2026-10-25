import { DateTime } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  clockOffsetMillisAtom,
  nowEpochSecondsAtom,
  nowUtcMinuteAtom,
} from "./clock.ts";

const epochSeconds = (instant: DateTime.Utc) =>
  Math.floor(instant.epochMilliseconds / 1000);

describe("app clock", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("advances shifted time across projections and restores system time", () => {
    const systemNow = DateTime.makeUnsafe("2026-10-09T10:15:42.123Z");
    const appNow = DateTime.makeUnsafe("2028-02-29T11:00:17.456Z");

    vi.useFakeTimers({ now: systemNow.epochMilliseconds });

    const registry = AtomRegistry.make();

    try {
      registry.mount(nowEpochSecondsAtom);
      registry.mount(nowUtcMinuteAtom);

      expect(registry.get(nowEpochSecondsAtom)).toBe(epochSeconds(systemNow));
      registry.set(
        clockOffsetMillisAtom,
        appNow.epochMilliseconds - systemNow.epochMilliseconds
      );
      expect(registry.get(nowEpochSecondsAtom)).toBe(epochSeconds(appNow));
      vi.advanceTimersByTime(60_000);

      const advancedNow = DateTime.makeUnsafe(
        appNow.epochMilliseconds + 60_000
      );

      expect(registry.get(nowEpochSecondsAtom)).toBe(epochSeconds(advancedNow));
      expect(registry.get(nowUtcMinuteAtom)).toStrictEqual(
        DateTime.startOf(advancedNow, "minute")
      );
      registry.set(clockOffsetMillisAtom, 0);
      expect(registry.get(nowEpochSecondsAtom)).toBe(
        epochSeconds(systemNow) + 60
      );
    } finally {
      registry.dispose();
    }
  });
});
