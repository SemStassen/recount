import { DateTime } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";

import { developerClockOffsetMillisAtom, nowUtcMinuteAtom } from "./clock.ts";

describe("app clock", () => {
  it("advances shifted time and restores system time", () => {
    const systemNow = DateTime.makeUnsafe("2026-10-09T10:15:42.123Z");
    const appNow = DateTime.makeUnsafe("2028-02-29T11:00:17.456Z");

    vi.useFakeTimers({ now: systemNow.epochMilliseconds });

    const registry = AtomRegistry.make();

    onTestFinished(() => {
      registry.dispose();
      vi.useRealTimers();
    });

    registry.mount(nowUtcMinuteAtom);

    expect(registry.get(nowUtcMinuteAtom)).toStrictEqual(
      DateTime.startOf(systemNow, "minute")
    );
    registry.set(
      developerClockOffsetMillisAtom,
      appNow.epochMilliseconds - systemNow.epochMilliseconds
    );
    expect(registry.get(nowUtcMinuteAtom)).toStrictEqual(
      DateTime.startOf(appNow, "minute")
    );
    vi.advanceTimersByTime(60_000);

    const advancedNow = DateTime.makeUnsafe(appNow.epochMilliseconds + 60_000);

    expect(registry.get(nowUtcMinuteAtom)).toStrictEqual(
      DateTime.startOf(advancedNow, "minute")
    );
    registry.set(developerClockOffsetMillisAtom, 0);
    expect(registry.get(nowUtcMinuteAtom)).toStrictEqual(
      DateTime.startOf(
        DateTime.makeUnsafe(systemNow.epochMilliseconds + 60_000),
        "minute"
      )
    );
  });
});
