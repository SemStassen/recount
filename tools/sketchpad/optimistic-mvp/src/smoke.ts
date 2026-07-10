import { Result } from "effect";

import { makeMemoryTrackedTimeStore } from "./memory-store";
import { RuntimeClient } from "./runtime-client";
import type { Actor } from "./runtime-server";
import { RuntimeServer } from "./runtime-server";
import { emptyTimeTrackingChangeset } from "./time-tracking";
import { command, makeTrackedTimeId } from "./time-tracking-demo";

const clientStore = await makeMemoryTrackedTimeStore();
const serverStore = await makeMemoryTrackedTimeStore();
const server = new RuntimeServer(serverStore);
const actor: Actor = {
  id: "demo-user",
  permissions: new Set(["timer.start", "timer.stop"]),
};
const events: Array<unknown> = [];
const client = new RuntimeClient({
  actor,
  localStore: clientStore,
  serverRuntime: server,
  onEvent: (...args) => {
    events.push(args);
  },
});

await client.dispatch(
  command.startTimer({ startedAt: new Date("2026-01-01T00:00:00Z") })
);

if (clientStore.getTimer() === null || serverStore.getTimer() === null) {
  throw new Error("start failed");
}

const timer = clientStore.getTimer();

if (timer === null) {
  throw new Error("timer disappeared");
}

await client.dispatch(
  command.stopTimer({
    timerId: timer.id,
    stoppedAt: new Date("2026-01-01T00:10:00Z"),
  })
);

if (clientStore.getTimer() !== null || serverStore.getTimer() !== null) {
  throw new Error("stop failed");
}

if (
  clientStore.timeEntries.length !== 1 ||
  serverStore.timeEntries.length !== 1
) {
  throw new Error("entry creation from stopped timer failed");
}

const rejectedByAuthz = await client.dispatch(
  command.createTimeEntry({
    startedAt: new Date("2026-01-01T01:00:00Z"),
    stoppedAt: new Date("2026-01-01T01:10:00Z"),
  })
);

if (Result.isSuccess(rejectedByAuthz)) {
  throw new Error("manual time entry should be rejected by server authz");
}

if (
  clientStore.timeEntries.length !== 1 ||
  serverStore.timeEntries.length !== 1
) {
  throw new Error("authz rollback failed");
}

client.clearLocalOnly();
server.forceApply({
  ...emptyTimeTrackingChangeset(),
  timer: {
    created: {
      id: makeTrackedTimeId(),
      startedAt: new Date("2026-01-01T02:00:00Z"),
    },
    deleted: null,
  },
});

const rejectedByConflict = await client.dispatch(
  command.startTimer({ startedAt: new Date("2026-01-01T03:00:00Z") })
);

if (Result.isSuccess(rejectedByConflict)) {
  throw new Error("conflict should reject");
}

if (clientStore.getTimer() !== null) {
  throw new Error("conflict rollback failed");
}

console.log("smoke ok");
