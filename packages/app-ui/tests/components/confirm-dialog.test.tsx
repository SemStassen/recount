// @vitest-environment happy-dom
import { Effect, Fiber } from "effect";
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vite-plus/test";

import {
  ConfirmDialogProvider,
  useConfirmDialog,
} from "../../src/components/confirm-dialog.tsx";
import type { ConfirmDialog } from "../../src/components/confirm-dialog.tsx";

const confirmation = {
  title: "Delete Website",
  description: "Deleted projects are permanently lost.",
  confirmLabel: "Delete project",
};

interface ConfirmProbeProps {
  readonly onConfirm: (confirm: ConfirmDialog) => void;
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
  const services: Array<ConfirmDialog> = [];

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

  const confirmDialog = () => {
    const [confirm] = services.slice(-1);

    if (confirm === undefined) {
      throw new Error("The confirm dialog did not render");
    }

    return confirm;
  };

  const ask = async (answer: () => void) => {
    const answered = Effect.runPromise(confirmDialog().ask(confirmation));

    await act(async () => {
      await Promise.resolve();
    });
    expect(document.body.textContent).toContain(confirmation.description);

    await act(async () => {
      answer();
      await Promise.resolve();
    });

    return await answered;
  };

  return {
    ask,
    confirmDialog,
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
      ).resolves.toMatchObject({ isConfirmed: false });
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
      ).resolves.toMatchObject({ isConfirmed: false });
    } finally {
      dialog.unmount();
    }
  });

  it("answers yes, and stays open as pending until the run closes it", async () => {
    const dialog = setup();

    try {
      const answer = await dialog.ask(() => {
        button(confirmation.confirmLabel).click();
      });

      expect(answer.isConfirmed).toBe(true);
      expect(document.body.textContent).toContain(confirmation.description);
      expect(button(confirmation.confirmLabel).getAttribute("aria-busy")).toBe(
        "true"
      );
      expect(() => button("Close")).not.toThrow();

      await act(async () => {
        await Effect.runPromise(answer.close);
      });

      expect(document.querySelector("[aria-busy=true]")).toBeNull();
    } finally {
      dialog.unmount();
    }
  });

  it("answers no when the provider unmounts with an open question", async () => {
    const dialog = setup();

    const answered = Effect.runPromise(
      dialog.confirmDialog().ask(confirmation)
    );

    await act(async () => {
      await Promise.resolve();
    });

    dialog.unmount();

    await expect(answered).resolves.toMatchObject({ isConfirmed: false });
  });

  it("answers no to the open question when another is asked", async () => {
    const dialog = setup();

    try {
      const first = Effect.runPromise(dialog.confirmDialog().ask(confirmation));

      await act(async () => {
        await Promise.resolve();
      });

      const second = Effect.runPromise(
        dialog
          .confirmDialog()
          .ask({ ...confirmation, title: "Delete Mobile app" })
      );

      await act(async () => {
        await Promise.resolve();
      });

      await expect(first).resolves.toMatchObject({ isConfirmed: false });
      expect(document.body.textContent).toContain("Delete Mobile app");

      await act(async () => {
        button("Cancel").click();
        await Promise.resolve();
      });

      await expect(second).resolves.toMatchObject({ isConfirmed: false });
    } finally {
      dialog.unmount();
    }
  });

  it("renders as an alertdialog without a close icon button", async () => {
    const dialog = setup();

    try {
      const answered = Effect.runPromise(
        dialog.confirmDialog().ask(confirmation)
      );

      await act(async () => {
        await Promise.resolve();
      });

      const alertDialog = document.querySelector("[role='alertdialog']");
      expect(alertDialog).not.toBeNull();
      expect(
        alertDialog?.querySelector("button[aria-label='Close']")
      ).toBeNull();

      await act(async () => {
        button("Cancel").click();
        await Promise.resolve();
      });

      await expect(answered).resolves.toMatchObject({ isConfirmed: false });
    } finally {
      dialog.unmount();
    }
  });

  it("closes the dialog cleanly when the asking fiber is interrupted", async () => {
    const dialog = setup();

    try {
      const fiber = Effect.runFork(dialog.confirmDialog().ask(confirmation));

      await act(async () => {
        await Promise.resolve();
      });

      expect(document.querySelector("[role='alertdialog']")).not.toBeNull();

      await act(async () => {
        await Effect.runPromise(Fiber.interrupt(fiber));
        await Promise.resolve();
      });

      expect(document.querySelector("[aria-busy=true]")).toBeNull();
    } finally {
      dialog.unmount();
    }
  });
});
