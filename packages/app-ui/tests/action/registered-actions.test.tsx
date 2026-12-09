// @vitest-environment happy-dom
import { RegistryContext } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";

import { defineAction } from "../../src/action/action.ts";
import {
  registeredActionsAtom,
  useRegisterSectionItems,
} from "../../src/action/registered-actions.ts";
import type { ActionSectionItem } from "../../src/action/registered-actions.ts";

const openPanelAction = defineAction({
  id: "panel.open",
  label: "Open panel",
  icon: Icons.PanelRight,
  isAvailable: () => true,
  run: () => Effect.void,
});

const closePanelAction = defineAction({
  id: "panel.close",
  label: "Close panel",
  icon: Icons.PanelRight,
  isAvailable: () => true,
  run: () => Effect.void,
});

interface SectionProps {
  readonly items: ReadonlyArray<ActionSectionItem>;
}

function Section({ items }: SectionProps) {
  useRegisterSectionItems("navigation", items);

  return null;
}

describe(useRegisterSectionItems, () => {
  it("keeps each owner's slot on updates, preserves duplicate run keys, and cleans up on unmount", () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const registry = AtomRegistry.make();
    const root = createRoot(document.createElement("div"));
    onTestFinished(() => {
      act(() => {
        root.unmount();
      });
      registry.dispose();
      vi.unstubAllGlobals();
    });

    const render = (
      items: ReadonlyArray<ActionSectionItem>,
      isFirstVisible = true
    ) => {
      act(() => {
        root.render(
          <RegistryContext value={registry}>
            {isFirstVisible && <Section key="first" items={items} />}
            <Section key="second" items={[openPanelAction]} />
          </RegistryContext>
        );
      });
    };

    render([openPanelAction, openPanelAction]);
    const original = registry.get(registeredActionsAtom);
    expect(original).toHaveLength(2);
    expect(original[0]).toMatchObject({
      kind: "section",
      items: [openPanelAction, openPanelAction],
    });

    render([openPanelAction, openPanelAction]);
    expect(registry.get(registeredActionsAtom)).toBe(original);

    render([openPanelAction]);
    const updated = registry.get(registeredActionsAtom);
    expect(updated.map((registration) => registration.id)).toStrictEqual(
      original.map((registration) => registration.id)
    );
    expect(updated[0]).toMatchObject({
      kind: "section",
      items: [openPanelAction],
    });

    render([closePanelAction]);
    const replaced = registry.get(registeredActionsAtom);
    expect(replaced.map((registration) => registration.id)).toStrictEqual(
      original.map((registration) => registration.id)
    );
    expect(replaced[0]).toMatchObject({
      kind: "section",
      items: [closePanelAction],
    });

    render([], false);
    expect(
      registry.get(registeredActionsAtom).map((registration) => registration.id)
    ).toStrictEqual([original[1]?.id]);

    act(() => {
      root.render(null);
    });
    expect(registry.get(registeredActionsAtom)).toStrictEqual([]);
  });
});
