import { readdirSync } from "node:fs";

import { defineRule } from "vite-plus/lint/plugins";

import { owner } from "./import-ownership.ts";

const capabilities = new Set(
  readdirSync(
    new URL(
      "../../../../packages/runtime-server/src/capabilities",
      import.meta.url
    )
  )
);

// The first segment under features/ or atoms/, without its extension.
function appUiArea(filename: string): string | undefined {
  const source = owner(filename);

  if (source?.name !== "app-ui") {
    return undefined;
  }

  return /^src\/(?:features|atoms)\/(?<area>[^/.]+)/u.exec(source.file)?.groups
    ?.area;
}

function singular(name: string): string | undefined {
  if (name.endsWith("ies")) {
    return `${name.slice(0, -3)}y`;
  }

  return name.endsWith("s") ? name.slice(0, -1) : undefined;
}

export const capabilityNameRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Name app-ui features and atoms with the capability id that domain and runtime-server use.",
    },
    schema: [],
    messages: {
      plural:
        "Name this `{{capability}}`, the capability id in domain and runtime-server, so one search finds the capability in every layer.",
    },
  },
  createOnce(context) {
    return {
      Program(node) {
        const area = appUiArea(context.filename);
        const capability = area === undefined ? undefined : singular(area);

        if (capability !== undefined && capabilities.has(capability)) {
          context.report({ node, messageId: "plural", data: { capability } });
        }
      },
    };
  },
});
