// @vitest-environment happy-dom
import { DateTime, Schema } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vite-plus/test";

import { useAppForm } from "./app-form.tsx";

vi.mock(import("../env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const StartForm = Schema.Struct({ start: Schema.DateTimeUtcFromMillis });

describe(useAppForm, () => {
  it("holds the initial value encoded and submits it decoded", async () => {
    const start = DateTime.makeUnsafe("2026-10-16T08:00:00Z");

    const onSubmit =
      vi.fn<(submission: { readonly value: typeof StartForm.Type }) => void>();

    function useStartForm() {
      return useAppForm({
        formId: "start",
        schema: StartForm,
        initialValue: { start },
        onSubmit,
      });
    }

    let form: ReturnType<typeof useStartForm> | undefined;

    function Harness() {
      form = useStartForm();

      return null;
    }

    act(() => {
      createRoot(document.createElement("div")).render(<Harness />);
    });

    expect(form?.state.values).toStrictEqual({
      start: start.epochMilliseconds,
    });

    await act(async () => {
      await form?.handleSubmit();
    });

    expect(onSubmit).toHaveBeenCalledWith({ value: { start } });
  });
});
