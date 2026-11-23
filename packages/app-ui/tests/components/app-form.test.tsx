// @vitest-environment happy-dom
import { Deferred, Effect } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vite-plus/test";

import { useAppForm } from "../../src/components/app-form.tsx";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

interface ProbeFormProps {
  readonly onSubmit: () => Promise<void>;
}

function ProbeForm({ onSubmit }: ProbeFormProps) {
  const form = useAppForm({ defaultValues: { name: "Website" }, onSubmit });

  return (
    <form.AppForm>
      <form.Form>
        <form.SubmitButton>Save</form.SubmitButton>
      </form.Form>
    </form.AppForm>
  );
}

describe("form.Form", () => {
  it("submits once when a second submit arrives during the first", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const gate = Deferred.makeUnsafe<boolean>();
    const submits: Array<string> = [];

    act(() => {
      root.render(
        <ProbeForm
          onSubmit={async () => {
            submits.push("Website");
            await Effect.runPromise(Deferred.await(gate));
          }}
        />
      );
    });

    const submit = async () => {
      await act(async () => {
        container
          .querySelector("form")
          ?.dispatchEvent(
            new Event("submit", { bubbles: true, cancelable: true })
          );
        await Promise.resolve();
      });
    };

    const submitButton = () => container.querySelector("button");

    await submit();
    await submit();

    expect(submits).toStrictEqual(["Website"]);
    expect(submitButton()?.getAttribute("aria-busy")).toBe("true");
    expect(submitButton()?.disabled).toBe(false);

    await act(async () => {
      await Effect.runPromise(Deferred.succeed(gate, true));
    });

    expect(submitButton()?.getAttribute("aria-busy")).toBe("false");

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
