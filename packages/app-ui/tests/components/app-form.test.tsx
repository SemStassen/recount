// @vitest-environment happy-dom
import { Deferred, Effect, Schema } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vite-plus/test";

import { useAppForm } from "../../src/components/app-form.tsx";

// oxlint-disable-next-line vitest/prefer-import-in-mock -- The runner needs the router, toasts and the confirm dialog; the form only needs its submit run.
vi.mock("#hooks/use-run-effect.ts", () => ({
  useRunEffect:
    () =>
    async <A,>(run: Effect.Effect<A>) =>
      await Effect.runPromiseExit(run),
}));

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const ProbeSchema = Schema.Struct({
  name: Schema.Trim.pipe(Schema.check(Schema.isNonEmpty())),
});

interface ProbeFormProps {
  readonly defaultName?: string;
  readonly onSubmit: (value: typeof ProbeSchema.Type) => Promise<void> | void;
}

function ProbeForm({ defaultName = "Website", onSubmit }: ProbeFormProps) {
  const form = useAppForm({
    schema: ProbeSchema,
    defaultValues: { name: defaultName },
    onSubmit: ({ value }) =>
      Effect.promise(async () => {
        await onSubmit(value);
      }),
  });

  return (
    <form.AppForm>
      <form.Form>
        <form.SubmitButton>Save</form.SubmitButton>
      </form.Form>
    </form.AppForm>
  );
}

describe("form.Form", () => {
  it("submits once with decoded values when a second submit arrives during the first", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const gate = Deferred.makeUnsafe<boolean>();
    const submits: Array<string> = [];

    act(() => {
      root.render(
        <ProbeForm
          defaultName="  Website  "
          onSubmit={async ({ name }) => {
            submits.push(name);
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

  it("blocks submission when schema validation fails", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const submits: Array<string> = [];

    act(() => {
      root.render(
        <ProbeForm
          defaultName="   "
          onSubmit={({ name }) => {
            submits.push(name);
          }}
        />
      );
    });

    await act(async () => {
      container
        .querySelector("form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
      await Promise.resolve();
    });

    expect(submits).toStrictEqual([]);

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
