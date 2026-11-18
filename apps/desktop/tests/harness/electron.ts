/**
 * One model of the Electron surface the desktop app uses. Vitest aliases
 * `electron` to this module, so source code and tests share one instance;
 * tests drive it through `fakeElectron`. The setup file resets it after each test.
 */
import { EventEmitter } from "node:events";

import { Effect, Latch, Path } from "effect";
import type { Schema } from "effect";

import type { DesktopBridge } from "../../src/ipc/contracts.ts";

interface MenuTemplateItem {
  readonly label?: string;
  readonly role?: string;
  readonly accelerator?: string;
  readonly id?: string;
  readonly enabled?: boolean;
  readonly submenu?: ReadonlyArray<MenuTemplateItem>;
  checked?: boolean;
  readonly click?: (item: MenuTemplateItem) => void;
}

/** What crosses Electron's structured clone in tests: JSON, plus values that are not. */
type IpcValue = Schema.Json | bigint | undefined;

type IpcHandler = (
  event: { readonly sender: { readonly id: number } },
  ...args: ReadonlyArray<Schema.Json | undefined>
) => IpcValue | Promise<IpcValue>;

type WindowOpenHandler = Parameters<
  Electron.WebContents["setWindowOpenHandler"]
>[0];

/** The keyboard shortcuts Electron gives menu roles that have none of their own. */
const roleAccelerators = new Map([
  ["quit", "CommandOrControl+Q"],
  ["close", "CommandOrControl+W"],
]);

// oxlint-disable-next-line unicorn/prefer-event-target -- Electron's APIs are Node event emitters.
const changes = new EventEmitter();

// Deferred so a waiting test sees the end of a synchronous series of calls,
// such as a tooltip followed by its menu, rather than the first of them.
const notify = () => {
  queueMicrotask(() => {
    changes.emit("change");
  });
};

interface FakeElectronState {
  isPackaged: boolean;
  readonly paths: Map<string, string>;
  dockShows: number;
  quitRequests: number;
  screenAccess: "granted" | "denied" | "not-determined";
  consentAnswer: "granted" | "denied";
  consentPrompts: number;
  readonly errorBoxes: Array<{ title: string; content: string }>;
  readonly openedExternally: Array<string>;
  // oxlint-disable-next-line eslint/no-use-before-define -- The fake menu records itself in this state, so the two refer to each other.
  applicationMenu: FakeMenu | undefined;
  // oxlint-disable-next-line eslint/no-use-before-define -- The fake window records itself in this state, so the two refer to each other.
  readonly windows: Array<FakeBrowserWindow>;
  // oxlint-disable-next-line eslint/no-use-before-define -- The fake tray records itself in this state, so the two refer to each other.
  readonly trays: Array<FakeTray>;
  readonly ipcHandlers: Map<string, IpcHandler>;
  readonly mainWorld: Map<string, DesktopBridge>;
}

const initialState = (): FakeElectronState => ({
  isPackaged: false,
  paths: new Map(),
  dockShows: 0,
  quitRequests: 0,
  screenAccess: "granted",
  consentAnswer: "granted",
  consentPrompts: 0,
  errorBoxes: [],
  openedExternally: [],
  applicationMenu: undefined,
  windows: [],
  trays: [],
  ipcHandlers: new Map(),
  mainWorld: new Map(),
});

// oxlint-disable-next-line recount/no-module-level-mutable-state -- Electron's own state is module-level; the setup file resets it after each test.
let state = initialState();

// oxlint-disable-next-line recount/no-module-level-mutable-state -- Like Electron, ids stay unique for the life of the process.
let nextWebContentsId = 1;

// oxlint-disable-next-line unicorn/prefer-event-target -- Electron's APIs are Node event emitters.
export const app = Object.assign(new EventEmitter(), {
  isPackaged: false,
  dock: {
    show: async () => {
      state.dockShows += 1;
      notify();
      await Promise.resolve();
    },
    hide: () => {
      // Only shows are observed.
    },
    setIcon: () => {
      // Dock icons are not rendered.
    },
  },
  getPath: (name: string) => {
    const path = state.paths.get(name);

    if (path === undefined) {
      throw new Error(`Set fakeElectron.state.paths "${name}" first.`);
    }

    return path;
  },
  setPath: (name: string, path: string) => {
    state.paths.set(name, path);
    notify();
  },
  getAppPath: () => "/recount",
  setName: () => {
    // The name only labels the real app.
  },
  requestSingleInstanceLock: () => true,
  whenReady: async () => {
    await Promise.resolve();
  },
  quit: () => {
    state.quitRequests += 1;
    notify();
  },
  exit: () => {
    // Exiting is the real process's concern; tests observe quit requests.
  },
  // A login launch is selected through process.argv, which works on every platform.
  getLoginItemSettings: () => ({ openAtLogin: false, wasOpenedAtLogin: false }),
  setLoginItemSettings: () => {
    // Start at Login only matters to the packaged app.
  },
});

// A getter, so a test can package the app after the module has loaded.
Object.defineProperty(app, "isPackaged", { get: () => state.isPackaged });

const currentWindow = () =>
  state.windows.findLast((window) => !window.isDestroyed());

const findItem = (
  items: ReadonlyArray<MenuTemplateItem>,
  matches: (item: MenuTemplateItem) => boolean
): MenuTemplateItem | undefined => {
  for (const item of items) {
    if (matches(item)) {
      return item;
    }

    const nested = item.submenu && findItem(item.submenu, matches);

    if (nested) {
      return nested;
    }
  }

  return undefined;
};

const activate = (item: MenuTemplateItem | undefined, name: string) => {
  if (item === undefined || item.enabled === false) {
    throw new Error(`No enabled menu item ${name}.`);
  }

  if (item.click) {
    item.click(item);
  } else if (item.role === "quit") {
    app.quit();
  } else if (item.role === "close") {
    currentWindow()?.close();
  } else {
    throw new Error(`The fake does not perform the ${item.role} role.`);
  }
};

// oxlint-disable-next-line unicorn/prefer-event-target -- Electron's APIs are Node event emitters.
class FakeMenu extends EventEmitter {
  readonly template: ReadonlyArray<MenuTemplateItem>;

  constructor(template: ReadonlyArray<MenuTemplateItem>) {
    super();
    this.template = template;
  }

  static buildFromTemplate(template: ReadonlyArray<MenuTemplateItem>) {
    return new FakeMenu(template);
  }

  static setApplicationMenu(menu: FakeMenu | null) {
    state.applicationMenu = menu ?? undefined;
    notify();
  }

  getMenuItemById(id: string) {
    return findItem(this.template, (item) => item.id === id) ?? null;
  }

  click(label: string) {
    this.emit("menu-will-show");
    activate(
      findItem(this.template, (item) => item.label === label),
      `"${label}"`
    );
  }

  labels() {
    return this.template.flatMap((item) =>
      item.label === undefined ? [] : [item.label]
    );
  }
}

// oxlint-disable-next-line unicorn/prefer-event-target -- Electron's APIs are Node event emitters.
class FakeTray extends EventEmitter {
  toolTip = "";
  contextMenu: FakeMenu | undefined;
  isDestroyed = false;

  constructor() {
    super();
    state.trays.push(this);
    notify();
  }

  setToolTip(toolTip: string) {
    this.toolTip = toolTip;
    notify();
  }

  setContextMenu(menu: FakeMenu) {
    this.contextMenu = menu;
    notify();
  }

  destroy() {
    this.isDestroyed = true;
    notify();
  }
}

// oxlint-disable-next-line unicorn/prefer-event-target -- Electron's APIs are Node event emitters.
class FakeWebContents extends EventEmitter {
  readonly id: number;
  isDestroyedFlag = false;
  windowOpenHandler: WindowOpenHandler | undefined;

  readonly session = {
    setPermissionRequestHandler: () => {
      // No test asks for a browser permission.
    },
    setPermissionCheckHandler: () => {
      // No test asks for a browser permission.
    },
  };

  constructor() {
    super();
    this.id = nextWebContentsId;
    nextWebContentsId += 1;
  }

  setWindowOpenHandler(handler: WindowOpenHandler) {
    this.windowOpenHandler = handler;
  }

  isDestroyed() {
    return this.isDestroyedFlag;
  }

  /** A link or script asks to leave the page; returns whether the app allowed it. */
  navigate(url: string) {
    let isPrevented = false;
    this.emit(
      "will-navigate",
      {
        preventDefault: () => {
          isPrevented = true;
        },
      },
      url
    );

    // oxlint-disable-next-line typescript/no-unnecessary-condition -- The will-navigate handler sets it, which TypeScript does not see.
    if (!isPrevented) {
      this.loadDocument();
    }

    return !isPrevented;
  }

  /** The page asks to open a new window, as a `target="_blank"` link does. */
  openWindow(url: string) {
    return this.windowOpenHandler?.({
      url,
      frameName: "",
      features: "",
      disposition: "foreground-tab",
      referrer: { url: "", policy: "default" },
    });
  }

  loadDocument() {
    this.emit("did-start-navigation", {
      isMainFrame: true,
      isSameDocument: false,
    });
    this.emit("did-navigate");
    this.emit("did-stop-loading");
  }

  crash() {
    this.emit("render-process-gone");
  }

  destroy() {
    if (!this.isDestroyedFlag) {
      this.isDestroyedFlag = true;
      this.emit("destroyed");
    }
  }
}

// oxlint-disable-next-line unicorn/prefer-event-target -- Electron's APIs are Node event emitters.
export class FakeBrowserWindow extends EventEmitter {
  readonly options: Electron.BrowserWindowConstructorOptions;
  readonly webContents = new FakeWebContents();
  url: string | undefined;
  isDestroyedFlag = false;

  constructor(options: Electron.BrowserWindowConstructorOptions) {
    super();
    this.options = options;
    state.windows.push(this);
    notify();
  }

  async loadURL(url: string) {
    this.url = url;
    this.webContents.loadDocument();
    await Promise.resolve();
  }

  async loadFile(file: string) {
    const url = await Path.Path.pipe(
      Effect.flatMap((path) => path.toFileUrl(file)),
      Effect.provide(Path.layer),
      Effect.runPromise
    );

    await this.loadURL(url.href);
  }

  isDestroyed() {
    return this.isDestroyedFlag;
  }

  // oxlint-disable-next-line class-methods-use-this -- Electron exposes this as a window method.
  isMinimized() {
    return false;
  }

  // oxlint-disable-next-line class-methods-use-this -- Electron exposes this as a window method.
  restore() {
    // Never minimized.
  }

  // oxlint-disable-next-line class-methods-use-this -- Electron exposes this as a window method.
  show() {
    // Always shown.
  }

  // oxlint-disable-next-line class-methods-use-this -- Electron exposes this as a window method.
  focus() {
    // Focus is not observed.
  }

  close() {
    this.destroy();
  }

  destroy() {
    if (this.isDestroyedFlag) {
      return;
    }

    this.isDestroyedFlag = true;
    this.webContents.destroy();
    this.emit("closed");
    notify();
  }
}

export const ipcMain = {
  handle: (channel: string, handler: IpcHandler) => {
    if (state.ipcHandlers.has(channel)) {
      throw new Error(
        `Attempted to register a second handler for '${channel}'`
      );
    }

    state.ipcHandlers.set(channel, handler);
    notify();
  },
  removeHandler: (channel: string) => {
    state.ipcHandlers.delete(channel);
    notify();
  },
};

/** Invokes a handler as Electron does: arguments and replies cross a structured clone. */
const invoke = async (
  senderId: number,
  channel: string,
  args: ReadonlyArray<Schema.Json | undefined>
) => {
  const handler = state.ipcHandlers.get(channel);

  if (handler === undefined) {
    throw new Error(`No handler registered for '${channel}'`);
  }

  const result = await handler(
    { sender: { id: senderId } },
    ...structuredClone(args)
  );

  return structuredClone(result);
};

export const ipcRenderer = {
  invoke: async (
    channel: string,
    ...args: ReadonlyArray<Schema.Json | undefined>
  ) => await invoke(currentWindow()?.webContents.id ?? 0, channel, args),
};

export const contextBridge = {
  exposeInMainWorld: (key: string, api: DesktopBridge) => {
    state.mainWorld.set(key, api);
    notify();
  },
};

export const Menu = FakeMenu;

export const Tray = FakeTray;

export const BrowserWindow = FakeBrowserWindow;

export const nativeImage = {
  createEmpty: () => ({
    addRepresentation: () => {
      // Tray icons are not rendered.
    },
    setTemplateImage: () => {
      // Tray icons are not rendered.
    },
  }),
};

export const shell = {
  openExternal: async (url: string) => {
    state.openedExternally.push(url);
    notify();
    await Promise.resolve();
  },
};

export const protocol = {
  handle: () => {
    // Requests are not served; the renderer is never loaded.
  },
  unhandle: () => {
    // See handle.
  },
};

export const net = {
  fetch: () => {
    throw new Error("The fake does not model network requests.");
  },
};

// oxlint-disable-next-line unicorn/prefer-event-target -- Electron's APIs are Node event emitters.
export const powerMonitor = Object.assign(new EventEmitter(), {
  getSystemIdleState: () => "active",
});

export const dialog = {
  showErrorBox: (title: string, content: string) => {
    state.errorBoxes.push({ title, content });
    notify();
  },
};

export const systemPreferences = {
  getMediaAccessStatus: () => state.screenAccess,
};

// Like macOS, listing screen sources asks for access only while undecided.
export const desktopCapturer = {
  getSources: async () => {
    if (state.screenAccess === "not-determined") {
      state.consentPrompts += 1;
      state.screenAccess = state.consentAnswer;
      notify();
    }

    await Promise.resolve();

    return [];
  },
};

export const fakeElectron = {
  app,
  ipcMain,
  get state() {
    return state;
  },
  get window() {
    return currentWindow();
  },
  get tray() {
    return state.trays.findLast((tray) => !tray.isDestroyed);
  },
  press: (accelerator: string) => {
    activate(
      findItem(
        state.applicationMenu?.template ?? [],
        (item) =>
          (item.accelerator ?? roleAccelerators.get(item.role ?? "")) ===
          accelerator
      ),
      accelerator
    );
  },
  /** Invokes an IPC channel from the renderer whose webContents has `senderId`. */
  invoke: async (
    channel: string,
    senderId: number,
    ...args: ReadonlyArray<Schema.Json | undefined>
  ) => await invoke(senderId, channel, args),
  /** Everything the app registers with Electron and must remove on quit. */
  registrations: () => ({
    appListeners: app
      .eventNames()
      .reduce((count, name) => count + app.listenerCount(name), 0),
    powerMonitorListeners: powerMonitor
      .eventNames()
      .reduce((count, name) => count + powerMonitor.listenerCount(name), 0),
    ipcHandlers: state.ipcHandlers.size,
    trays: state.trays.filter((tray) => !tray.isDestroyed).length,
    windows: state.windows.filter((window) => !window.isDestroyed()).length,
  }),
  waitFor: Effect.fnUntraced(function* (isReached: () => boolean) {
    const reached = yield* Latch.make();

    const check = () => {
      if (isReached()) {
        reached.openUnsafe();
      }
    };

    yield* Effect.acquireRelease(
      Effect.sync(() => {
        changes.on("change", check);
      }),
      () =>
        Effect.sync(() => {
          changes.removeListener("change", check);
        })
    );
    check();
    yield* reached.await;
  }, Effect.scoped),
  reset: () => {
    app.removeAllListeners();
    powerMonitor.removeAllListeners();
    changes.removeAllListeners();
    state = initialState();
  },
};
