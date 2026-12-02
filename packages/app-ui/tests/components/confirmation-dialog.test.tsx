// @vitest-environment happy-dom
import { RegistryContext } from "@effect/atom-react";
import { AtomRegistry } from "effect/reactivity";
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vite-plus/test";

import { ConfirmationDialog } from "../../src/components/confirmation-dialog.tsx";
import { confirmationDialogAtom } from "../../src/runtime/confirmation.ts";
import type { ConfirmationQuestion } from "../../src/runtime/confirmation.ts";

const question: ConfirmationQuestion = {
  title: "Delete Website",
  description: "Deleted projects are permanently lost.",
  confirmLabel: "Delete project",
};

function button(name: string) {
  const found = [...document.querySelectorAll("button")].find(
    (element) => element.textContent === name
  );

  if (found === undefined) {
    throw new Error(`No ${name} button`);
  }

  return found;
}

async function press(event: () => void) {
  await act(async () => {
    event();
    await Promise.resolve();
  });
}

function setup() {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const atomRegistry = AtomRegistry.make();

  act(() => {
    root.render(
      <StrictMode>
        <RegistryContext.Provider value={atomRegistry}>
          <ConfirmationDialog />
        </RegistryContext.Provider>
      </StrictMode>
    );
  });

  const ask = async () => {
    await act(async () => {
      atomRegistry.set(confirmationDialogAtom, { status: "asking", question });
      await Promise.resolve();
    });
  };

  return {
    ask,
    status: () => atomRegistry.get(confirmationDialogAtom).status,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe(ConfirmationDialog, () => {
  it("shows the question as an alertdialog without a close icon button", async () => {
    const dialog = setup();

    try {
      await dialog.ask();

      const alertDialog = document.querySelector("[role='alertdialog']");

      expect(alertDialog?.textContent).toContain(question.description);
      expect(
        alertDialog?.querySelector("button[aria-label='Close']")
      ).toBeNull();
    } finally {
      dialog.unmount();
    }
  });

  it("closes when the person cancels", async () => {
    const dialog = setup();

    try {
      await dialog.ask();
      await press(() => {
        button("Cancel").click();
      });

      expect(dialog.status()).toBe("closed");
    } finally {
      dialog.unmount();
    }
  });

  it("closes when the person presses Escape", async () => {
    const dialog = setup();

    try {
      await dialog.ask();
      await press(() => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
        );
      });

      expect(dialog.status()).toBe("closed");
    } finally {
      dialog.unmount();
    }
  });

  it("becomes pending on confirm, with a busy button and Close", async () => {
    const dialog = setup();

    try {
      await dialog.ask();
      await press(() => {
        button(question.confirmLabel).click();
      });

      expect(dialog.status()).toBe("pending");
      expect(button(question.confirmLabel).getAttribute("aria-busy")).toBe(
        "true"
      );
      expect(() => button("Close")).not.toThrow();

      await press(() => {
        button("Close").click();
      });

      expect(dialog.status()).toBe("closed");
    } finally {
      dialog.unmount();
    }
  });
});
