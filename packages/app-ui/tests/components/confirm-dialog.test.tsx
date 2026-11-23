// @vitest-environment happy-dom
import { Effect } from "effect";
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vite-plus/test";

import {
  ConfirmDialogProvider,
  useConfirmDialog,
} from "../../src/components/confirm-dialog.tsx";
import type { Confirm } from "../../src/runtime/action-services.ts";

const confirmation = {
  title: "Delete Website",
  description: "Deleted projects are permanently lost.",
  confirmLabel: "Delete project",
};

interface ConfirmProbeProps {
  readonly onConfirm: (confirm: Confirm["Service"]) => void;
}

function ConfirmProbe({ onConfirm }: ConfirmProbeProps) {
  onConfirm(useConfirmDialog());

  return null;
}

function button(name: string) {
  const found = [...document.querySelectorAll("button")].find(
    (element) => element.textContent === name
  );

  if (found === undefined) {
    throw new Error(`No ${name} button`);
  }

  return found;
}

function setup() {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const services: Array<Confirm["Service"]> = [];

  act(() => {
    root.render(
      <StrictMode>
        <ConfirmDialogProvider>
          <ConfirmProbe
            onConfirm={(confirm) => {
              services.push(confirm);
            }}
          />
        </ConfirmDialogProvider>
      </StrictMode>
    );
  });

  const ask = async (answer: () => void) => {
    const [confirm] = services.slice(-1);

    if (confirm === undefined) {
      throw new Error("The confirm dialog did not render");
    }

    const isConfirmed = Effect.runPromise(confirm.ask(confirmation));

    await act(async () => {
      await Promise.resolve();
    });
    expect(document.body.textContent).toContain(confirmation.description);

    await act(async () => {
      answer();
      await Promise.resolve();
    });

    return await isConfirmed;
  };

  return {
    ask,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe(ConfirmDialogProvider, () => {
  it("answers no when the person cancels", async () => {
    const dialog = setup();

    try {
      await expect(
        dialog.ask(() => {
          button("Cancel").click();
        })
      ).resolves.toBe(false);
    } finally {
      dialog.unmount();
    }
  });

  it("answers no when the person presses Escape", async () => {
    const dialog = setup();

    try {
      await expect(
        dialog.ask(() => {
          document.activeElement?.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
          );
        })
      ).resolves.toBe(false);
    } finally {
      dialog.unmount();
    }
  });

  it("answers yes when the person confirms", async () => {
    const dialog = setup();

    try {
      await expect(
        dialog.ask(() => {
          button(confirmation.confirmLabel).click();
        })
      ).resolves.toBe(true);
    } finally {
      dialog.unmount();
    }
  });
});
