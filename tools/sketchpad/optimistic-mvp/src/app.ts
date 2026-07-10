import { makeMemoryTrackedTimeStore } from "./memory-store";
import { RuntimeClient } from "./runtime-client";
import type { Actor } from "./runtime-server";
import { RuntimeServer } from "./runtime-server";
import { emptyTimeTrackingChangeset } from "./time-tracking";
import {
  command,
  makeTrackedTimeId,
  serializeStore,
} from "./time-tracking-demo";

const MANUAL_ENTRY_DURATION_MS = 25 * 60 * 1000;

const getElement = (selector: string): Element => {
  const element = document.querySelector(selector);

  if (element === null) {
    throw new Error(`Missing element: ${selector}`);
  }

  return element;
};

const getPreElement = (selector: string): HTMLPreElement => {
  const element = getElement(selector);

  if (!(element instanceof HTMLPreElement)) {
    throw new Error(`Expected pre element: ${selector}`);
  }

  return element;
};

const getButtonElement = (selector: string): HTMLButtonElement => {
  const element = getElement(selector);

  if (!(element instanceof HTMLButtonElement)) {
    throw new Error(`Expected button element: ${selector}`);
  }

  return element;
};

const getOrderedListElement = (selector: string): HTMLOListElement => {
  const element = getElement(selector);

  if (!(element instanceof HTMLOListElement)) {
    throw new Error(`Expected ordered list element: ${selector}`);
  }

  return element;
};

const clientStore = await makeMemoryTrackedTimeStore();
const serverStore = await makeMemoryTrackedTimeStore();
const serverRuntime = new RuntimeServer(serverStore);
const actor: Actor = {
  id: "demo-user",
  permissions: new Set(["timer.start", "timer.stop"]),
};

const elements = {
  clientState: getPreElement("#client-state"),
  serverState: getPreElement("#server-state"),
  log: getOrderedListElement("#log"),
  startTimer: getButtonElement("#start-timer"),
  stopTimer: getButtonElement("#stop-timer"),
  createEntry: getButtonElement("#create-entry"),
  serverConflict: getButtonElement("#server-conflict"),
  clientClear: getButtonElement("#client-clear"),
  reset: getButtonElement("#reset"),
};

const formatDate = (date: Date): string =>
  date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

const printable = (value: unknown): string =>
  JSON.stringify(
    value,
    (_key, item: unknown) => {
      if (item instanceof Date) {
        return formatDate(item);
      }

      return item;
    },
    2
  );

const log = (
  label: string,
  commandInput: { readonly type: string; readonly commandId: string },
  detail?: unknown
): void => {
  const item = document.createElement("li");
  const labelElement = document.createElement("strong");
  labelElement.textContent = label;
  const commandIdElement = document.createElement("code");
  commandIdElement.textContent = commandInput.commandId;

  item.append(labelElement, ` ${commandInput.type} `, commandIdElement);

  if (
    typeof detail === "object" &&
    detail !== null &&
    "_tag" in detail &&
    typeof detail._tag === "string"
  ) {
    const errorTag = document.createElement("span");
    errorTag.textContent = ` (${detail._tag})`;
    item.append(errorTag);
  }

  elements.log.prepend(item);
};

const clientRuntime = new RuntimeClient({
  actor,
  localStore: clientStore,
  serverRuntime,
  onEvent: (label, commandInput, detail) => {
    log(label, commandInput, detail);
    render();
  },
});

function render(): void {
  elements.clientState.textContent = printable({
    ...serializeStore(clientStore),
    pendingCommands: clientRuntime.pendingCommands,
  });

  elements.serverState.textContent = printable(serializeStore(serverStore));
}

elements.startTimer.addEventListener("click", () => {
  void clientRuntime.dispatch(command.startTimer());
  render();
});

elements.stopTimer.addEventListener("click", () => {
  const timer = clientStore.getTimer();

  if (timer === null) {
    log("ui skipped", { type: "timer.stop", commandId: "no-timer" });
    return;
  }

  void clientRuntime.dispatch(command.stopTimer({ timerId: timer.id }));
  render();
});

elements.createEntry.addEventListener("click", () => {
  const stoppedAt = new Date();
  const startedAt = new Date(stoppedAt.getTime() - MANUAL_ENTRY_DURATION_MS);
  void clientRuntime.dispatch(
    command.createTimeEntry({ startedAt, stoppedAt })
  );
  render();
});

elements.serverConflict.addEventListener("click", () => {
  const timer = {
    id: makeTrackedTimeId(),
    startedAt: new Date(),
  };

  serverRuntime.forceApply({
    ...emptyTimeTrackingChangeset(),
    timer: {
      created: timer,
      deleted: null,
    },
  });

  log("server direct write", { type: "timer.start", commandId: "server-only" });
  render();
});

elements.clientClear.addEventListener("click", () => {
  clientRuntime.clearLocalOnly();
  log("client local reset", { type: "timer.start", commandId: "client-only" });
  render();
});

elements.reset.addEventListener("click", () => {
  clientRuntime.clearLocalOnly();
  serverStore.clear();
  elements.log.textContent = "";
  render();
});

render();
