import { describe, expect, it } from "@effect/vitest";
import babel from "@rolldown/plugin-babel";
import { reactCompilerPreset } from "@vitejs/plugin-react";
import { build } from "vite-plus";

import {
  hoistNestedGeneratorsPlugin,
  hoistNestedGeneratorsPreset,
} from "../hoist-nested-generators.ts";

interface CompilerLogEvent {
  readonly kind: string;
}

const buildVirtualModule = async (
  source: string,
  filename: string,
  babelPlugin: ReturnType<typeof babel>
): Promise<string> => {
  const virtualId = `/virtual/${filename}`;

  const result = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      rolldownOptions: {
        input: virtualId,
        preserveEntrySignatures: "exports-only",
        external: () => true,
      },
    },
    plugins: [
      {
        name: "virtual-test-module",
        resolveId(id) {
          return id === virtualId ? virtualId : undefined;
        },
        load(id) {
          return id === virtualId ? source : undefined;
        },
      },
      babelPlugin,
    ],
  });

  const outputs = Array.isArray(result) ? result : [result];

  for (const output of outputs) {
    if ("output" in output) {
      const [chunk] = output.output;

      return chunk.code;
    }
  }

  return "";
};

const compileWithAppUiBabel = async (source: string) => {
  const events: Array<CompilerLogEvent> = [];

  const code = await buildVirtualModule(
    source,
    "Component.tsx",
    babel({
      // Babel runs presets right-to-left, matching packages/app-ui/vite.config.ts.
      presets: [
        reactCompilerPreset({
          logger: {
            logEvent(_filename, event) {
              events.push(event);
            },
          },
        }),
        hoistNestedGeneratorsPreset(),
      ],
    })
  );

  return { code, events };
};

const hoistOnly = async (source: string) =>
  await buildVirtualModule(
    source,
    "runtime.js",
    babel({ plugins: [hoistNestedGeneratorsPlugin] })
  );

describe(hoistNestedGeneratorsPlugin, () => {
  it("compiles a component with an inline Effect.fnUntraced capturing only module bindings", async () => {
    const { code, events } = await compileWithAppUiBabel(`
      import { Effect } from "effect";

      export function CreateClientDialog() {
        const form = useWorkspaceForm({
          onSubmit: Effect.fnUntraced(function* ({ value }) {
            const client = yield* mutateWorkspace(value);
            dialogHandle.close();
            yield* navigateTo({ id: client.id });
          }),
        });

        return <form onSubmit={form.handleSubmit} />;
      }
    `);

    expect(events.map((event) => event.kind)).toStrictEqual(["CompileSuccess"]);
    expect(code).toContain("react/compiler-runtime");
    expect(code).toContain("_hoistedGen");
  });

  it("compiles a component capturing props and the enclosing form binding without TDZ", async () => {
    const { code, events } = await compileWithAppUiBabel(`
      import { Effect } from "effect";

      export function CreateClientDialog({ onCreated }: { onCreated: (id: string) => void }) {
        const form = useWorkspaceForm({
          onSubmit: Effect.fnUntraced(function* ({ value }) {
            const client = yield* mutateWorkspace(value);
            onCreated(client.id);
            form.reset();
          }),
        });

        return <form onSubmit={form.handleSubmit} />;
      }
    `);

    expect(events.map((event) => event.kind)).toStrictEqual(["CompileSuccess"]);
    expect(code).toContain("react/compiler-runtime");
    expect(code).toContain("_hoistedGen");
  });

  it("compiles nested Effect.gen inside an arrow function inside a component", async () => {
    const { code, events } = await compileWithAppUiBabel(`
      import { Effect } from "effect";

      export function ActionButton({ id }: { id: string }) {
        const [run] = useWorkspaceRunner();

        return (
          <button
            onClick={() => {
              void run(
                Effect.gen(function* () {
                  yield* deleteItem(id);
                })
              );
            }}
          />
        );
      }
    `);

    expect(events.map((event) => event.kind)).toStrictEqual(["CompileSuccess"]);
    expect(code).toContain("react/compiler-runtime");
  });

  it("preserves lazy capture of later-initialized bindings in the hoisted factory", async () => {
    const output = await hoistOnly(`
      export function makeRunner(prefix) {
        const holder = {
          run: function* (input) {
            const first = yield prefix + ":" + input;
            return first + ":" + holder.suffix;
          },
          suffix: "done",
        };
        return holder;
      }
    `);

    expect(output).toContain("function _hoistedGen(_ctx)");
    expect(output).toContain("_ctx()");
    expect(output).toContain("_hoistedGen(() => ({");
  });

  it("skips hoisting when a captured binding is reassigned", async () => {
    const output = await hoistOnly(`
      export function outer() {
        let count = 0;
        return function* () {
          count += 1;
          yield count;
        };
      }
    `);

    expect(output).not.toContain("_hoistedGen");
  });
});
