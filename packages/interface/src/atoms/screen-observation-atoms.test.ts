import { Cause, Deferred, Effect, Option } from "effect";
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
  ScreenObservationAdapter,
  ScreenObservationStatus,
} from "../platform/screen-observation.ts";
import { screenObservationAtoms } from "./screen-observation-atoms.ts";

const status = (capturePreference: "enabled" | "paused") => ({
  capturePreference,
  authorization: "authorized" as const,
  collector:
    capturePreference === "enabled"
      ? ("running" as const)
      : ("stopped" as const),
  historyAvailability:
    capturePreference === "enabled"
      ? ("available" as const)
      : ("unavailableWhilePaused" as const),
});

const adapter: ScreenObservationAdapter = {
  getActivitySummary: () => Effect.die("not used"),
  getStatus: () => Effect.succeed(status("paused")),
  retryCollector: () => Effect.succeed(status("enabled")),
  setCapturePreference: (preference) => Effect.succeed(status(preference)),
  updateAuthorization: () => Effect.succeed(status("paused")),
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
      ScreenObservationAdapter["setCapturePreference"]
    >(adapter.setCapturePreference);

    const atoms = screenObservationAtoms({ ...adapter, setCapturePreference });
    registry.mount(atoms.status);
    registry.mount(atoms.setCapturePreference);
    expect(AsyncResult.value(registry.get(atoms.status))).toStrictEqual(
      Option.some(status("paused"))
    );
    expect(setCapturePreference).not.toHaveBeenCalled();
    registry.set(atoms.setCapturePreference, "enabled");
    expect(
      AsyncResult.value(registry.get(atoms.setCapturePreference))
    ).toStrictEqual(Option.some(status("enabled")));
    expect(setCapturePreference).toHaveBeenCalledExactlyOnceWith("enabled");
  });

  it("refreshes after a sidecar exit and stops polling when settings close", async () => {
    vi.useFakeTimers();
    let preference: "enabled" | "paused" = "paused";

    const getStatus = vi.fn<ScreenObservationAdapter["getStatus"]>(() =>
      Effect.succeed(status(preference))
    );

    const atoms = screenObservationAtoms({
      ...adapter,
      getStatus,
      setCapturePreference: (next) =>
        Effect.sync(() => {
          preference = next;

          return status(preference);
        }),
    });

    try {
      const unmountResult = registry.mount(atoms.status);
      const unmountMutation = registry.mount(atoms.setCapturePreference);
      registry.set(atoms.setCapturePreference, "enabled");
      expect(AsyncResult.value(registry.get(atoms.status))).toStrictEqual(
        Option.some(status("enabled"))
      );
      await vi.advanceTimersByTimeAsync(5000);
      expect(AsyncResult.value(registry.get(atoms.status))).toStrictEqual(
        Option.some(status("enabled"))
      );
      preference = "paused";
      await vi.advanceTimersByTimeAsync(5000);
      expect(AsyncResult.value(registry.get(atoms.status))).toStrictEqual(
        Option.some(status("paused"))
      );
      unmountResult();
      unmountMutation();
      await vi.advanceTimersByTimeAsync(1);
      const reads = getStatus.mock.calls.length;
      await vi.advanceTimersByTimeAsync(15_000);
      expect(getStatus).toHaveBeenCalledTimes(reads);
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

    registry.mount(atoms.status);
    registry.mount(atoms.setCapturePreference);
    registry.set(atoms.setCapturePreference, "enabled");
    expect(registry.get(atoms.setCapturePreference).waiting).toBeTruthy();
    expect(AsyncResult.value(registry.get(atoms.status))).toStrictEqual(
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

  it("keeps a failed toggle separate from refreshed status, without repeating it", () => {
    let preference: "enabled" | "paused" = "paused";
    const error = new ScreenObservationFailedError({});

    const setCapturePreference = vi.fn<
      ScreenObservationAdapter["setCapturePreference"]
    >(() =>
      Effect.sync(() => {
        preference = "enabled";
      }).pipe(Effect.andThen(Effect.fail(error)))
    );

    const atoms = screenObservationAtoms({
      ...adapter,
      getStatus: () => Effect.sync(() => status(preference)),
      setCapturePreference,
    });

    registry.mount(atoms.status);
    registry.mount(atoms.setCapturePreference);
    registry.set(atoms.setCapturePreference, "enabled");
    expect(
      AsyncResult.error(registry.get(atoms.setCapturePreference))
    ).toStrictEqual(Option.some(error));
    registry.refresh(atoms.status);
    expect(AsyncResult.value(registry.get(atoms.status))).toStrictEqual(
      Option.some(status("enabled"))
    );
    expect(
      AsyncResult.error(registry.get(atoms.setCapturePreference))
    ).toStrictEqual(Option.some(error));
    registry.set(atoms.setCapturePreference, Atom.Reset);
    expect(AsyncResult.value(registry.get(atoms.status))).toStrictEqual(
      Option.some(status("enabled"))
    );
    expect(setCapturePreference).toHaveBeenCalledOnce();
  });

  it("keeps a successful toggle successful when the following status read fails", () => {
    let changed = false;

    const atoms = screenObservationAtoms({
      ...adapter,
      getStatus: () =>
        changed
          ? Effect.fail(new ScreenObservationFailedError({}))
          : Effect.succeed(status("paused")),
      setCapturePreference: (preference) =>
        Effect.sync(() => {
          changed = true;

          return status(preference);
        }),
    });

    registry.mount(atoms.status);
    registry.mount(atoms.setCapturePreference);
    registry.set(atoms.setCapturePreference, "enabled");
    expect(
      AsyncResult.value(registry.get(atoms.setCapturePreference))
    ).toStrictEqual(Option.some(status("enabled")));
    expect(AsyncResult.isFailure(registry.get(atoms.status))).toBeTruthy();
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
      getStatus: () => {
        throw new Error("broken bridge");
      },
    });

    registry.mount(atoms.status);
    const result = registry.get(atoms.status);
    expect(result._tag).toBe("Failure");
    const cause = Option.getOrThrow(AsyncResult.cause(result));
    expect(Cause.hasDies(cause)).toBeTruthy();
    expect(Cause.pretty(cause)).toContain("broken bridge");
  });

  it("does not replay a mutation when the settings are reopened", async () => {
    const setCapturePreference = vi.fn<
      ScreenObservationAdapter["setCapturePreference"]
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
      getStatus: () => Effect.never.pipe(Effect.ensuring(Effect.sync(cleanup))),
    });

    const unmount = registry.mount(atoms.status);
    expect(registry.get(atoms.status).waiting).toBeTruthy();
    unmount();
    await vi.waitFor(() => {
      expect(cleanup).toHaveBeenCalledOnce();
    });
  });
});
