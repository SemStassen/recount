import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vite-plus/test";

const pluginPath = fileURLToPath(new URL("../index.ts", import.meta.url));

describe("boolean-naming", () => {
  test("checks boolean bindings without guessing types or enforcing property names", () => {
    const directory = mkdtempSync(
      path.join(tmpdir(), "recount-boolean-naming-")
    );

    try {
      writeFileSync(
        path.join(directory, "package.json"),
        JSON.stringify({ name: "lint-fixture", private: true, type: "module" })
      );
      writeFileSync(
        path.join(directory, "vite.config.mjs"),
        `export default ${JSON.stringify({
          lint: {
            categories: { correctness: "off" },
            jsPlugins: [{ name: "recount", specifier: pluginPath }],
            rules: { "recount/boolean-naming": "error" },
          },
        })}`
      );
      const valid = path.join(directory, "valid.tsx");
      writeFileSync(
        valid,
        `
          const isActive = true;
          let hasEntries: boolean;
          const canEdit = !readOnly;
          const shouldSave = count > 0;
          const willRetry = (attempt !== 0);
          const didFinish = true && false;
          const doesMatch = condition ? true : false;
          function update(isEnabled: boolean, canSave = false) {}
          const active = getActive();
          const label = ready && "ready";
          const result = ready || false;
          const count = 1;
          const name = "active";
          const flags = { active: true };
          type Props = { disabled: boolean; active?: boolean };
          class Panel { disabled: boolean = false; }
          const panel = <Panel disabled />;
          function SubmitButton({ disabled = false, ...props }: Props) {
            return <button {...props} disabled={disabled} />;
          }
          const { checked = false, readOnly = false } = inputProps;
          { const { disabled: disabled = false } = buttonProps; }
          { const { "disabled": disabled = false } = buttonProps; }
          { const { ["disabled"]: disabled = false } = buttonProps; }
          const { input: { required = false } } = props;
          const { disabled: isDisabled = false } = buttonProps;
          const value: string | boolean = false;
          // oxlint-disable-next-line recount/boolean-naming
          const external = true;
        `
      );
      const invalid = path.join(directory, "invalid.tsx");
      writeFileSync(
        invalid,
        `
          const active = true;
          let enabled: boolean;
          const editable = !readOnly;
          const matches = count === 0;
          const bigger = count > 0;
          const present = "key" in object;
          const instance = object instanceof Panel;
          const combined = true && false;
          const conditional = condition ? true : false;
          const island = false;
          const isactive = true;
          function update(enabled: boolean, editable = false) {}
          const typed: boolean = true;
          const { active: selected = false } = flags;
          const disabled = false;
          const { disabled: buttonDisabled = false } = props;
          const { [key]: checked = false } = props;
          const [visible = false] = values;
        `
      );

      const good = spawnSync("vp", ["lint", valid], {
        cwd: directory,
        encoding: "utf-8",
      });

      expect(good.error).toBeUndefined();
      expect(good.status).toBe(0);

      const bad = spawnSync("vp", ["lint", invalid, "--format", "json"], {
        cwd: directory,
        encoding: "utf-8",
      });

      expect(bad.error).toBeUndefined();
      expect(bad.status).toBe(1);
      expect(bad.stdout.match(/recount\(boolean-naming\)/gu)).toHaveLength(19);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 20_000);
});
