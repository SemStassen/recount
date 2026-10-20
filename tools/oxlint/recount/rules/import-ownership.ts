import { readdirSync } from "node:fs";
import path from "node:path";

import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

interface Owner {
  readonly kind: string;
  readonly name: string;
  readonly file: string;
}

function owner(filename: string): Owner | undefined {
  const parts = filename.replaceAll("\\", "/").split("/");

  const index = parts.findIndex(
    (part) => part === "packages" || part === "apps"
  );

  const kind = parts[index];
  const name = parts[index + 1];

  if (index === -1 || kind === undefined || name === undefined) {
    return undefined;
  }

  return { kind, name, file: parts.slice(index + 2).join("/") };
}

const testSupport = /(?:^|\/)tests\/|\.test\.[cm]?[jt]sx?$/u;

const applications = new Set(
  readdirSync(new URL("../../../../apps", import.meta.url))
);

function importedFile(filename: string, specifier: string): string {
  if (specifier.startsWith(".")) {
    return path.resolve(path.dirname(filename), specifier);
  }

  const current = owner(filename);

  if (specifier.startsWith("#") && current !== undefined) {
    const relative = specifier.slice(1);

    const file =
      current.name === "domain" && !relative.includes("/")
        ? `${relative}/index.ts`
        : relative;

    return `/${current.kind}/${current.name}/src/${file}`;
  }

  if (specifier.startsWith("@recount/")) {
    const [name, ...parts] = specifier.slice("@recount/".length).split("/");
    const relative = parts.join("/");

    const capability =
      name === "runtime-server" ? `capabilities/${relative}` : relative;

    return `/${name !== undefined && applications.has(name) ? "apps" : "packages"}/${name}/src/${capability}`;
  }

  return specifier;
}

function crossesPrivateCapability(
  source: Owner,
  target: Owner | undefined,
  specifier: string
): boolean {
  if (
    target === undefined ||
    target.name !== source.name ||
    (source.name !== "domain" && source.name !== "runtime-server")
  ) {
    return false;
  }

  const prefix = source.name === "domain" ? "src/" : "src/capabilities/";

  const sourceCapability = source.file.startsWith(prefix)
    ? source.file.slice(prefix.length).split("/")[0]
    : undefined;

  const targetCapability = target.file.startsWith(prefix)
    ? target.file.slice(prefix.length).split("/")[0]
    : undefined;

  const publicImport = specifier.startsWith("@recount/")
    ? /^@recount\/(?:domain|runtime-server)\/[^/]+(?:\/(?:ports|adapters))?$/u.test(
        specifier
      )
    : /(?:^|\/)(?:index|ports|adapters)(?:\.ts)?$/u.test(target.file) ||
      /^#capabilities\/[^/]+(?:\/adapters)?$/u.test(specifier);

  return (
    sourceCapability !== undefined &&
    targetCapability !== undefined &&
    sourceCapability !== targetCapability &&
    !publicImport
  );
}

function importsServerImplementation(
  source: Owner,
  target: Owner | undefined,
  specifier: string
): boolean {
  return (
    (source.name === "app-ui" || source.name === "ui") &&
    (source.file.startsWith("src/") || source.file.startsWith("tests/")) &&
    (target?.name === "runtime-server" ||
      target?.name === "db" ||
      /^(?:node:|electron(?:\/|$)|alchemy(?:\/|$)|@linear\/sdk(?:\/|$)|pg$)/u.test(
        specifier
      ))
  );
}

/** Packages that may import only the listed packages and Effect. */
const dependencyLimits = new Map([
  [
    "domain",
    {
      packages: new Set(["domain", "kernel", "event-sourcing"]),
      reason:
        "Domain modules depend only on domain, kernel, event sourcing, and Effect.",
    },
  ],
  [
    "event-sourcing",
    {
      packages: new Set(["event-sourcing"]),
      reason:
        "The event sourcing library depends only on itself and Effect, so it stays publishable.",
    },
  ],
]);

function restrictedDependencyViolation(
  source: Owner,
  target: Owner | undefined,
  specifier: string
): string | undefined {
  const limit = dependencyLimits.get(source.name);

  if (limit === undefined) {
    return undefined;
  }

  // Tests may also use Effect's companion packages, such as its test runner and database drivers.
  const allowed = target
    ? target.kind === "packages" && limit.packages.has(target.name)
    : specifier === "effect" ||
      specifier.startsWith("effect/") ||
      (testSupport.test(source.file) && specifier.startsWith("@effect/"));

  return allowed ? undefined : limit.reason;
}

/** Checks ownership for literal imports, including relative and package-alias imports. */
export function importOwnershipViolation(
  filename: string,
  specifier: string
): string | undefined {
  const source = owner(filename);

  if (source === undefined) {
    return undefined;
  }

  const targetPath = importedFile(filename, specifier);
  const target = owner(targetPath);

  if (source.kind === "packages" && target?.kind === "apps") {
    return "Packages depend on shared contracts, not application implementations.";
  }

  if (!testSupport.test(source.file) && testSupport.test(targetPath)) {
    return "Production modules cannot import test support.";
  }

  const dependencyViolation = restrictedDependencyViolation(
    source,
    target,
    specifier
  );

  if (dependencyViolation !== undefined) {
    return dependencyViolation;
  }

  if (importsServerImplementation(source, target, specifier)) {
    return "Browser UI depends on browser-safe contracts, not server or host implementations.";
  }

  if (crossesPrivateCapability(source, target, specifier)) {
    return "Cross-capability imports use the owning capability's public entry point, ports, or adapters.";
  }

  return undefined;
}

export const importOwnershipRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Enforce package and capability ownership." },
    schema: [],
    messages: { ownership: "{{reason}}" },
  },
  createOnce(context) {
    function check(node: ESTree.Node): void {
      // oxlint-disable-next-line anti-slop/no-runtime-typeof -- ESTree literals also represent numbers and booleans; import specifiers must be strings.
      if (node.type !== "Literal" || typeof node.value !== "string") {
        return;
      }

      const reason = importOwnershipViolation(context.filename, node.value);

      if (reason !== undefined) {
        context.report({ node, messageId: "ownership", data: { reason } });
      }
    }

    return {
      ImportDeclaration: (node) => {
        check(node.source);
      },
      ExportNamedDeclaration: (node) => {
        if (node.source !== null) {
          check(node.source);
        }
      },
      ExportAllDeclaration: (node) => {
        check(node.source);
      },
      ImportExpression: (node) => {
        check(node.source);
      },
      TSImportType: (node) => {
        check(node.source);
      },
      TSExternalModuleReference: (node) => {
        check(node.expression);
      },
    };
  },
});
