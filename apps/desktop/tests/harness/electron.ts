/**
 * One model of the Electron surface the desktop app uses. Vitest aliases
 * `electron` to this module, so source code and tests share one instance;
 * tests drive it through `fakeElectron`. The setup file resets it after each test.
 */
// oxlint-disable unicorn/prefer-event-target -- Electron's APIs are Node event emitters.
import { EventEmitter } from "node:events";
import { pathToFileURL } from "node:url";

import { Deferred, Effect } from "effect";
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

type ProtocolHandler = (request: Request) => Promise<Response>;

type WindowOpenHandler = Parameters<
  Electron.WebContents["setWindowOpenHandler"]
>[0];

type PermissionRequestHandler = Parameters<
  Electron.Session["setPermissionRequestHandler"]
>[0];

type PermissionCheckHandler = Parameters<
  Electron.Session["setPermissionCheckHandler"]
>[0];

/** The keyboard shortcuts Electron gives menu roles that have none of their own. */
const roleAccelerators = new Map([
  ["quit", "CommandOrControl+Q"],
  ["close", "CommandOrControl+W"],
]);

/** Notified on every change a test may wait for. */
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
  idleState: "active" | "locked";
  screenAccess: "granted" | "denied" | "not-determined";
  /** What the user answers when macOS asks for Screen Recording access. */
  consentAnswer: "granted" | "denied";
  consentPrompts: number;
  readonly errorBoxes: Array<{ title: string; content: string }>;
  readonly openedExternally: Array<string>;
  applicationMenu: FakeMenu | undefined;
  readonly windows: Array<FakeBrowserWindow>;
  readonly trays: Array<FakeTray>;
  readonly ipcHandlers: Map<string, IpcHandler>;
  readonly protocols: Map<string, ProtocolHandler>;
  readonly mainWorld: Map<string, DesktopBridge>;
}

const initialState = (): FakeElectronState => ({
  isPackaged: false,
  paths: new Map(),
  dockShows: 0,
  quitRequests: 0,
  idleState: "active",
  screenAccess: "granted",
  consentAnswer: "granted",
  consentPrompts: 0,
  errorBoxes: [],
  openedExternally: [],
  applicationMenu: undefined,
  windows: [],
  trays: [],
  ipcHandlers: new Map(),
  protocols: new Map(),
  mainWorld: new Map(),
});

let state = initialState();

let nextWebContentsId = 1;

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
    fakeElectron.window?.close();
  } else {
    throw new Error(`The fake does not perform the ${item.role} role.`);
  }
};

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

  /** Opens the menu and clicks an item by its label, as a user would. */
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

class FakeSession {
  permissionRequestHandler: PermissionRequestHandler | undefined;
  permissionCheckHandler: PermissionCheckHandler | undefined;

  setPermissionRequestHandler(handler: PermissionRequestHandler) {
    this.permissionRequestHandler = handler;
  }

  setPermissionCheckHandler(handler: PermissionCheckHandler) {
    this.permissionCheckHandler = handler;
  }
}

class FakeWebContents extends EventEmitter {
  readonly id: number;
  isDestroyedFlag = false;
  windowOpenHandler: WindowOpenHandler | undefined;

  readonly session = new FakeSession();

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

  /** A full document load, as on reload or an allowed navigation. */
  loadDocument() {
    this.emit("did-start-navigation", {
      isMainFrame: true,
      isSameDocument: false,
    });
    this.emit("did-navigate");
    this.emit("did-stop-loading");
  }

  /** The renderer process dies. */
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

export class FakeBrowserWindow extends EventEmitter {
  readonly options: Electron.BrowserWindowConstructorOptions;
  readonly webContents = new FakeWebContents();
  url: string | undefined;
  isVisible = true;
  isFocused = false;
  isMinimizedFlag = false;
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

  async loadFile(path: string) {
    await this.loadURL(pathToFileURL(path).href);
  }

  isDestroyed() {
    return this.isDestroyedFlag;
  }

  isMinimized() {
    return this.isMinimizedFlag;
  }

  restore() {
    this.isMinimizedFlag = false;
    notify();
  }

  show() {
    this.isVisible = true;
    notify();
  }

  focus() {
    this.isFocused = true;
    notify();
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

  return structuredClone(
    await handler({ sender: { id: senderId } }, ...structuredClone(args))
  );
};

export const ipcRenderer = {
  invoke: async (
    channel: string,
    ...args: ReadonlyArray<Schema.Json | undefined>
  ) => await invoke(fakeElectron.window?.webContents.id ?? 0, channel, args),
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
  createFromBitmap: () => {
    const image = {
      isTemplate: false,
      setTemplateImage: (isTemplate: boolean) => {
        image.isTemplate = isTemplate;
      },
    };

    return image;
  },
};

export const shell = {
  openExternal: async (url: string) => {
    state.openedExternally.push(url);
    notify();
    await Promise.resolve();
  },
};

export const protocol = {
  handle: (scheme: string, handler: ProtocolHandler) => {
    state.protocols.set(scheme, handler);
    notify();
  },
  unhandle: (scheme: string) => {
    state.protocols.delete(scheme);
    notify();
  },
};

export const net = {
  fetch: () => {
    throw new Error("The fake does not model network requests.");
  },
};

export const powerMonitor = Object.assign(new EventEmitter(), {
  getSystemIdleState: () => state.idleState,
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
  powerMonitor,
  get state() {
    return state;
  },
  /** The dashboard window, while one is open. */
  get window() {
    return state.windows.findLast((window) => !window.isDestroyed());
  },
  /** The menu-bar item, while one exists. */
  get tray() {
    return state.trays.findLast((tray) => !tray.isDestroyed);
  },
  /** Presses a keyboard shortcut against the application menu. */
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
  /** Waits until the fake reaches a state, re-checking after every change. */
  waitFor: (isReached: () => boolean) =>
    Effect.gen(function* () {
      const reached = yield* Deferred.make<boolean>();

      const check = () => {
        if (isReached()) {
          Deferred.doneUnsafe(reached, Effect.succeed(true));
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
      yield* Deferred.await(reached);
    }).pipe(Effect.scoped),
  reset: () => {
    app.removeAllListeners();
    powerMonitor.removeAllListeners();
    changes.removeAllListeners();
    state = initialState();
  },
};
