import { DateTime } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";

import {
  developerClockOffsetMillisAtom,
  nowEpochSecondsAtom,
  nowUtcMinuteAtom,
} from "./clock.ts";

const epochSeconds = (instant: DateTime.Utc) =>
  Math.floor(instant.epochMilliseconds / 1000);

describe("app clock", () => {
  it("advances shifted time across projections and restores system time", () => {
    const systemNow = DateTime.makeUnsafe("2026-10-09T10:15:42.123Z");
    const appNow = DateTime.makeUnsafe("2028-02-29T11:00:17.456Z");

    vi.useFakeTimers({ now: systemNow.epochMilliseconds });

    const registry = AtomRegistry.make();

    onTestFinished(() => {
      registry.dispose();
      vi.useRealTimers();
    });

    registry.mount(nowEpochSecondsAtom);
    registry.mount(nowUtcMinuteAtom);

    expect(registry.get(nowEpochSecondsAtom)).toBe(epochSeconds(systemNow));
    registry.set(
      developerClockOffsetMillisAtom,
      appNow.epochMilliseconds - systemNow.epochMilliseconds
    );
    expect(registry.get(nowEpochSecondsAtom)).toBe(epochSeconds(appNow));
    vi.advanceTimersByTime(60_000);

    const advancedNow = DateTime.makeUnsafe(appNow.epochMilliseconds + 60_000);

    expect(registry.get(nowEpochSecondsAtom)).toBe(epochSeconds(advancedNow));
    expect(registry.get(nowUtcMinuteAtom)).toStrictEqual(
      DateTime.startOf(advancedNow, "minute")
    );
    registry.set(developerClockOffsetMillisAtom, 0);
    expect(registry.get(nowEpochSecondsAtom)).toBe(
      epochSeconds(systemNow) + 60
    );
  });
});
