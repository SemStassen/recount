import { describe, expect, it, vi } from "vite-plus/test";

import { commandMenuContributions } from "#features/command-menu/contributions.ts";

import type { Action } from "./action.ts";
import { workspacePages } from "./workspace-pages.ts";

// Action modules reach components, and tests run without the StyleX compiler, so its
// definitions pass their input through.
// oxlint-disable-next-line vitest/prefer-import-in-mock -- The pass-throughs do not match the compile-time signatures, so the typed form refuses them.
vi.mock("@stylexjs/stylex", () => ({
  create: <Styles>(styles: Styles) => styles,
  defineVars: <Vars>(vars: Vars) => vars,
  defineConsts: <Consts>(consts: Consts) => consts,
  keyframes: () => "",
  props: () => ({}),
}));

vi.mock(import("#env.ts"), () => ({
  env: { VITE_BACKEND_URL: "http://localhost" },
}));

type AnyAction = Action<never>;

/** What an action module exports: actions, action lists, and lookup tables such as labels. */
type ActionModuleExport =
  | AnyAction
  | ReadonlyArray<AnyAction>
  | Readonly<Record<string, string>>;

const modules: Record<
  string,
  Record<string, ActionModuleExport>
> = import.meta.glob("../features/**/*-actions.ts", { eager: true });

const isList = (value: ActionModuleExport): value is ReadonlyArray<AnyAction> =>
  Array.isArray(value);

const isAction = (value: ActionModuleExport): value is AnyAction =>
  !isList(value) && "id" in value && "run" in value;

const files = Object.entries(modules).map(([path, exports]) => ({
  entity: /(?<entity>[^/]+)-actions\.ts$/u.exec(path)?.groups?.entity,
  lists: Object.values(exports).filter(isList),
  actions: Object.values(exports).flatMap((value) => {
    if (isList(value)) {
      return value;
    }

    return isAction(value) ? [value] : [];
  }),
}));

// An action is often exported alone and in its list, so it counts once.
const entityOf = new Map(
  files.flatMap(({ entity, actions }) =>
    actions.map((action) => [action, entity] as const)
  )
);

const hotkeyKey = (action: AnyAction) =>
  action.hotkey === undefined ? [] : [[action.hotkey].flat().join(" ")];

describe("action conventions", () => {
  it("finds the actions", () => {
    expect(entityOf.size).toBeGreaterThan(0);
  });

  it("gives every action a unique id", () => {
    const ids = [...entityOf.keys()].map((action) => action.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("starts every id with the entity of its file", () => {
    const misnamed = [...entityOf].flatMap(([action, entity]) =>
      action.id.startsWith(`${entity}.`) ? [] : [action.id]
    );

    expect(misnamed).toStrictEqual([]);
  });

  it("uses each hotkey once per action list", () => {
    for (const { lists } of files) {
      for (const list of lists) {
        const keys = list.flatMap(hotkeyKey);

        expect(new Set(keys).size).toBe(keys.length);
      }
    }
  });

  // Within one group a second shortcut would be dropped without a word, so none may exist.
  it("uses each hotkey once in the command menu's Create group", () => {
    const keys = commandMenuContributions
      .flatMap(({ actions }) => actions)
      .flatMap(({ hotkey }) =>
        hotkey === undefined ? [] : [[hotkey].flat().join(" ")]
      );

    expect(new Set(keys).size).toBe(keys.length);
  });

  it("keeps action hotkeys clear of the first key of a page shortcut", () => {
    const pageStarts = new Set<string>(
      workspacePages.flatMap(({ hotkey }) => hotkey.slice(0, 1))
    );

    const clashing = [...entityOf.keys()].flatMap((action) =>
      hotkeyKey(action).some((key) => pageStarts.has(key)) ? [action.id] : []
    );

    expect(clashing).toStrictEqual([]);
  });
});
