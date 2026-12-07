import type { jsonSchemaToType } from "@cloudflare/codemode";
import { WorkspaceActor } from "@recount/kernel";
import { Effect, Option, Schema, String } from "effect";
import { Tool } from "effect/ai";
import { Hex } from "effect/encoding";

import { isOffered } from "./mcp-auth.ts";
import { mcpOperationNames, mcpOperations } from "./mcp-operations.ts";
import type { McpOperationName } from "./mcp-operations.ts";
import { RequestedMcpResource } from "./requested-mcp-resource.ts";

export const mcpOperationsNamespace = "recount";

const describeMcpOperation = (
  name: McpOperationName,
  toTypeDeclaration: typeof jsonSchemaToType
) => {
  const mcpOperation = mcpOperations[name];
  const typeName = String.capitalize(name);

  const inputParameter = Option.isSome(
    Schema.decodeOption(Schema.toCodecJson(mcpOperation.input))({})
  )
    ? "input?"
    : "input";

  return {
    name,
    text: [
      toTypeDeclaration(
        Tool.getJsonSchemaFromSchema(mcpOperation.input),
        `${typeName}Input`
      ),
      toTypeDeclaration(
        Tool.getJsonSchemaFromSchema(mcpOperation.success),
        `${typeName}Output`
      ),
      `/** ${mcpOperation.description} Needs the ${mcpOperation.oauthScope} OAuth scope. */`,
      `function ${name}(${inputParameter}: ${typeName}Input): Promise<${typeName}Output>;`,
    ].join("\n"),
  };
};

export const SearchInput = Schema.Struct({
  query: Schema.String.annotate({
    description:
      "Words to find in operation names and descriptions, such as `time entries`. An empty query returns every operation.",
  }),
});

export const SearchOutput = Schema.Struct({
  declarationsVersion: Schema.String.annotate({
    description:
      "Changes when any operation declaration changes. Search again when it differs from the version you used.",
  }),
  declarations: Schema.String,
});

const isQueryMatch = (query: string, name: string, description: string) => {
  const words = query.toLowerCase().split(/\s+/u).filter(String.isNonEmpty);
  const text = `${name} ${description}`.toLowerCase();

  if (words.length === 0) {
    return true;
  }

  return words.some((word) => text.includes(word));
};

export const searchMcpOperations = Effect.fn("McpSearch.searchMcpOperations")(
  function* ({ query }: typeof SearchInput.Type) {
    const workspaceActor = yield* WorkspaceActor;
    const requestedMcpResource = yield* RequestedMcpResource;

    // The package entry imports `cloudflare:workers`, which only the Worker runtime has, so load it on use.
    const { jsonSchemaToType } = yield* Effect.promise(
      async () => await import("@cloudflare/codemode")
    );

    const declarations = mcpOperationNames.map((name) =>
      describeMcpOperation(name, jsonSchemaToType)
    );

    const matches = declarations.filter(
      ({ name }) =>
        isOffered(
          mcpOperations[name].permissions,
          workspaceActor,
          requestedMcpResource
        ) && isQueryMatch(query, name, mcpOperations[name].description)
    );

    const digest = yield* Effect.promise(
      async () =>
        await globalThis.crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(
            declarations.map(({ text }) => text).join("\n")
          )
        )
    );

    return {
      declarationsVersion: Hex.encode(new Uint8Array(digest)).slice(0, 12),
      declarations: [
        "/** A failed operation throws this error. Read `code` to recover, and follow `hint`. */",
        "type RecountOperationError = Error & { code: string; hint?: string };",
        `declare namespace ${mcpOperationsNamespace} {`,
        ...matches.map(({ text }) => text),
        "}",
      ].join("\n"),
    };
  }
);
