import { Cause, DateTime, Deferred, Duration, Effect, Option } from "effect";
import { AsyncResult, Atom, AtomRegistry } from "effect/unstable/reactivity";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import {
  ScreenObservationFailedError,
  ScreenRecordingPermissionRequiredError,
} from "../platform/screen-observation.ts";
import type {
  ScreenObservation,
  ScreenObservationStatus,
} from "../platform/screen-observation.ts";
import { screenObservationAtoms } from "./screen-observation.ts";

const status = (capturePreference: "enabled" | "paused") => ({
  capturePreference,

  screenpipeState:
    capturePreference === "enabled"
      ? ("running" as const)
      : ("stopped" as const),
  historyAvailability:
    capturePreference === "enabled"
      ? ("available" as const)
      : ("unavailableWhilePaused" as const),
});

const adapter: ScreenObservation = {
  getActivitySummary: () => Effect.die("not used"),
  getCaptureStatus: () => Effect.succeed(status("paused")),
  retryScreenpipeStartup: () => Effect.succeed(status("enabled")),
  setCapturePreference: (preference) => Effect.succeed(status(preference)),
};

describe("screen observation atoms", () => {
  let registry: AtomRegistry.AtomRegistry;

  beforeEach(() => {
    registry = AtomRegistry.make();
  });
  afterEach(() => {
    registry.dispose();
  });

  it("loads status on subscription and changes state only on an explicit write", () => {
    const setCapturePreference = vi.fn<
      ScreenObservation["setCapturePreference"]
    >(adapter.setCapturePreference);

    const atoms = screenObservationAtoms({ ...adapter, setCapturePreference });
    registry.mount(atoms.captureStatus);
    registry.mount(atoms.setCapturePreference);
    expect(AsyncResult.value(registry.get(atoms.captureStatus))).toStrictEqual(
      Option.some(status("paused"))
    );
    expect(setCapturePreference).not.toHaveBeenCalled();
    registry.set(atoms.setCapturePreference, "enabled");
    expect(
      AsyncResult.value(registry.get(atoms.setCapturePreference))
    ).toStrictEqual(Option.some(status("enabled")));
    expect(setCapturePreference).toHaveBeenCalledExactlyOnceWith("enabled");
  });

  it("requests an explicit 24-hour activity range and recomputes it on refresh", () => {
    vi.useFakeTimers();

    const getActivitySummary = vi.fn<ScreenObservation["getActivitySummary"]>(
      () =>
        Effect.succeed({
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
            start: "2026-06-08T13:00:00Z",
            end: "2026-06-09T13:00:00Z",
          },
          total_active_minutes: 0,
          total_frames: 0,
          windows: [],
        })
    );

    try {
      const now = DateTime.makeUnsafe("2026-06-09T13:00:00Z");
      vi.setSystemTime(DateTime.toEpochMillis(now));
      const atoms = screenObservationAtoms({ ...adapter, getActivitySummary });
      registry.mount(atoms.activitySummary);
      expect(getActivitySummary).toHaveBeenLastCalledWith({
        start: DateTime.subtractDuration(now, Duration.hours(24)),
        end: now,
      });

      vi.setSystemTime(
        DateTime.toEpochMillis(DateTime.addDuration(now, Duration.hours(1)))
      );
      registry.refresh(atoms.activitySummary);
      expect(getActivitySummary).toHaveBeenLastCalledWith({
        start: DateTime.subtractDuration(now, Duration.hours(23)),
        end: DateTime.addDuration(now, Duration.hours(1)),
      });
    } finally {
      registry.dispose();
      vi.useRealTimers();
    }
  });

  it("refreshes after a sidecar exit and stops polling when settings close", async () => {
    vi.useFakeTimers();
    let preference: "enabled" | "paused" = "paused";

    const getCaptureStatus = vi.fn<ScreenObservation["getCaptureStatus"]>(() =>
      Effect.succeed(status(preference))
    );

    const atoms = screenObservationAtoms({
      ...adapter,
      getCaptureStatus,
      setCapturePreference: (next) =>
        Effect.sync(() => {
          preference = next;

          return status(preference);
        }),
    });

    try {
      const unmountResult = registry.mount(atoms.captureStatus);
      const unmountMutation = registry.mount(atoms.setCapturePreference);
      registry.set(atoms.setCapturePreference, "enabled");
      expect(
        AsyncResult.value(registry.get(atoms.captureStatus))
      ).toStrictEqual(Option.some(status("enabled")));
      await vi.advanceTimersByTimeAsync(5000);
      expect(
        AsyncResult.value(registry.get(atoms.captureStatus))
      ).toStrictEqual(Option.some(status("enabled")));
      preference = "paused";
      await vi.advanceTimersByTimeAsync(5000);
      expect(
        AsyncResult.value(registry.get(atoms.captureStatus))
      ).toStrictEqual(Option.some(status("paused")));
      unmountResult();
      unmountMutation();
      await vi.advanceTimersByTimeAsync(1);
      const reads = getCaptureStatus.mock.calls.length;
      await vi.advanceTimersByTimeAsync(15_000);
      expect(getCaptureStatus).toHaveBeenCalledTimes(reads);
    } finally {
      registry.dispose();
      vi.useRealTimers();
    }
  });

  it("exposes pending work and its final status without a separate loading flag", async () => {
    const completed = Deferred.makeUnsafe<ScreenObservationStatus>();

    const atoms = screenObservationAtoms({
      ...adapter,
      setCapturePreference: () => Deferred.await(completed),
    });

    registry.mount(atoms.captureStatus);
    registry.mount(atoms.setCapturePreference);
    registry.set(atoms.setCapturePreference, "enabled");
    expect(registry.get(atoms.setCapturePreference).waiting).toBeTruthy();
    expect(AsyncResult.value(registry.get(atoms.captureStatus))).toStrictEqual(
      Option.some(status("paused"))
    );
    await Effect.runPromise(Deferred.succeed(completed, status("enabled")));
    await vi.waitFor(() => {
      const result = registry.get(atoms.setCapturePreference);
      expect(result.waiting).toBeFalsy();
      expect(AsyncResult.value(result)).toStrictEqual(
        Option.some(status("enabled"))
      );
    });
  });

  it("refreshes status after a failed toggle without losing its error or repeating it", () => {
    let preference: "enabled" | "paused" = "paused";
    const error = new ScreenObservationFailedError({});

    const setCapturePreference = vi.fn<
      ScreenObservation["setCapturePreference"]
    >(() =>
      Effect.sync(() => {
        preference = "enabled";
      }).pipe(Effect.andThen(Effect.fail(error)))
    );

    const atoms = screenObservationAtoms({
      ...adapter,
      getCaptureStatus: () => Effect.sync(() => status(preference)),
      setCapturePreference,
    });

    registry.mount(atoms.captureStatus);
    registry.mount(atoms.setCapturePreference);
    registry.set(atoms.setCapturePreference, "enabled");
    expect(
      AsyncResult.error(registry.get(atoms.setCapturePreference))
    ).toStrictEqual(Option.some(error));
    expect(AsyncResult.value(registry.get(atoms.captureStatus))).toStrictEqual(
      Option.some(status("enabled"))
    );
    expect(
      AsyncResult.error(registry.get(atoms.setCapturePreference))
    ).toStrictEqual(Option.some(error));
    registry.set(atoms.setCapturePreference, Atom.Reset);
    expect(AsyncResult.value(registry.get(atoms.captureStatus))).toStrictEqual(
      Option.some(status("enabled"))
    );
    expect(setCapturePreference).toHaveBeenCalledOnce();
  });

  it("keeps a successful toggle successful when the following status read fails", () => {
    let changed = false;

    const atoms = screenObservationAtoms({
      ...adapter,
      getCaptureStatus: () =>
        changed
          ? Effect.fail(new ScreenObservationFailedError({}))
          : Effect.succeed(status("paused")),
      setCapturePreference: (preference) =>
        Effect.sync(() => {
          changed = true;

          return status(preference);
        }),
    });

    registry.mount(atoms.captureStatus);
    registry.mount(atoms.setCapturePreference);
    registry.set(atoms.setCapturePreference, "enabled");
    expect(
      AsyncResult.value(registry.get(atoms.setCapturePreference))
    ).toStrictEqual(Option.some(status("enabled")));
    expect(
      AsyncResult.isFailure(registry.get(atoms.captureStatus))
    ).toBeTruthy();
  });

  it("retains permission errors for recovery-specific rendering", () => {
    const error = new ScreenRecordingPermissionRequiredError({});

    const atoms = screenObservationAtoms({
      ...adapter,
      setCapturePreference: () => Effect.fail(error),
    });

    registry.mount(atoms.setCapturePreference);
    registry.set(atoms.setCapturePreference, "enabled");
    expect(
      AsyncResult.error(registry.get(atoms.setCapturePreference))
    ).toStrictEqual(Option.some(error));
  });

  it("contains synchronous adapter defects as failure state", () => {
    const atoms = screenObservationAtoms({
      ...adapter,
      getCaptureStatus: () => {
        throw new Error("broken bridge");
      },
    });

    registry.mount(atoms.captureStatus);
    const result = registry.get(atoms.captureStatus);
    expect(result._tag).toBe("Failure");
    const cause = Option.getOrThrow(AsyncResult.cause(result));
    expect(Cause.hasDies(cause)).toBeTruthy();
    expect(Cause.pretty(cause)).toContain("broken bridge");
  });

  it("does not replay a mutation when the settings are reopened", async () => {
    const setCapturePreference = vi.fn<
      ScreenObservation["setCapturePreference"]
    >(adapter.setCapturePreference);

    const atoms = screenObservationAtoms({ ...adapter, setCapturePreference });
    const unmount = registry.mount(atoms.setCapturePreference);
    registry.set(atoms.setCapturePreference, "enabled");
    unmount();
    await vi.waitFor(() => {
      expect(registry.getNodes().has(atoms.setCapturePreference)).toBeFalsy();
    });
    registry.mount(atoms.setCapturePreference);
    expect(registry.get(atoms.setCapturePreference)._tag).toBe("Initial");
    expect(setCapturePreference).toHaveBeenCalledOnce();
  });

  it("interrupts pending work when the final subscriber leaves", async () => {
    const cleanup = vi.fn<() => void>();

    const atoms = screenObservationAtoms({
      ...adapter,
      getCaptureStatus: () =>
        Effect.never.pipe(Effect.ensuring(Effect.sync(cleanup))),
    });

    const unmount = registry.mount(atoms.captureStatus);
    expect(registry.get(atoms.captureStatus).waiting).toBeTruthy();
    unmount();
    await vi.waitFor(() => {
      expect(cleanup).toHaveBeenCalledOnce();
    });
  });
});
